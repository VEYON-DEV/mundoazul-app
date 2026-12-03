package expo.modules.mundocompanion.render3d

import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.junit.Assert.*
import org.junit.Test

/** Un triángulo con cabecera válida: el mismo formato que arma head-packet.ts. */
internal fun testPacket(vertices: Int = 3, indices: IntArray = intArrayOf(0, 1, 2), edit: (ByteBuffer) -> Unit = {}): ByteArray {
  val size = HeadPacket.bytes(vertices, indices.size)
  val buf = ByteBuffer.allocate(size).order(ByteOrder.LITTLE_ENDIAN)
  fun f(word: Int, vararg v: Float) = v.forEachIndexed { i, x -> buf.putFloat((word + i) * 4, x) }
  buf.putInt(0, HeadPacket.MAGIC)
  buf.putShort(4, HeadPacket.VERSION.toShort())
  buf.putShort(6, HeadPacket.HEADER_WORDS.toShort())
  buf.putInt(8, vertices)
  buf.putInt(12, indices.size)
  f(4, -1f, -1f, -1f, 1f, 1f, 1f, 0f, 0f, 0f)
  f(13, 28f, 0f, 0f, 3f, 0f, 0f, 0f, 1f, 6f)
  f(22, 0.8f, 0.8f, 0.9f, 0.5f, 0.4f, 0.3f)
  for (i in 0 until 3) f(28 + i * 6, 0f, 1f, 0f, 1f, 1f, 1f)
  f(46, 1f)
  buf.putInt(47 * 4, HeadPacket.PHASES.size)
  for (p in 0 until HeadPacket.PHASES.size) f(48 + p * 12, 30f, 1000f, 300f, 0.05f, 0.1f, 0f, 0.02f, 0f, 0f, 0.01f, 2f, 0f)
  val start = HeadPacket.HEADER_WORDS * 4
  for (i in 0 until vertices) {
    f(start / 4 + i * 3, (i % 2).toFloat(), (i / 2 % 2).toFloat(), 0f)
    buf.put(start + vertices * 12 + i * 4 + 2, 127)
    buf.put(start + vertices * 16 + i * 4, 200.toByte())
    buf.put(start + vertices * 16 + i * 4 + 3, 255.toByte())
  }
  indices.forEachIndexed { i, x -> buf.putShort(start + vertices * 20 + i * 2, x.toShort()) }
  edit(buf)
  return buf.array()
}

class HeadPacketTest {
  private fun rejects(code: String, data: ByteArray) {
    val error = assertThrows(HeadPacketException::class.java) { HeadPacket.parse(data) }
    assertEquals(code, error.code)
  }

  @Test fun readsHeaderGeometryAndMotionIntoGpuReadyBuffers() {
    val head = HeadPacket.parse(testPacket())
    assertEquals(3, head.vertexCount)
    assertEquals(3, head.indexCount)
    assertEquals(28f, head.camera.fov)
    assertEquals(HeadPacket.PHASES.toSet(), head.motion.keys)
    assertEquals(3 * 20, head.vertices.capacity())
    assertTrue(head.vertices.isDirect && head.indices.isDirect)
    assertEquals(36, head.normalOffset)
    assertEquals(48, head.colorOffset)
  }

  @Test fun revisionIsFnv1aAndLengthLikeJs() {
    // Valores de revisionOf en head-packet.ts.
    assertEquals("811c9dc5-0", HeadPacket.revisionOf(ByteArray(0)))
    assertEquals("56cf37ab-3", HeadPacket.revisionOf(byteArrayOf(1, 2, 3)))
    assertEquals(HeadPacket.revisionOf(testPacket()), HeadPacket.parse(testPacket()).revision)
  }

  @Test fun onlyExactBytesSkipAnUpdateNotTheRevision() {
    // Colisión FNV congelada (generada una vez fuera de la suite) en los colores RGBA de los dos primeros vértices:
    // el estado FNV tras esos 8 bytes es 0x107f632f en ambos y lo que sigue es igual, así que la revisión coincide.
    val a = withColors(215, 113, 25, 255, 105, 203, 92, 255)
    val b = withColors(61, 13, 184, 255, 58, 185, 230, 255)
    assertFalse(a.contentEquals(b))
    assertEquals(HeadPacket.revisionOf(a), HeadPacket.revisionOf(b))
    assertFalse(HeadPacket.parse(a).sameAs(HeadPacket.parse(b)))
    assertTrue(HeadPacket.parse(a).sameAs(HeadPacket.parse(a.copyOf())))
  }

  private fun withColors(vararg rgba: Int) = testPacket().also { data ->
    val at = HeadPacket.HEADER_WORDS * 4 + 3 * 16
    rgba.forEachIndexed { k, v -> data[at + k] = v.toByte() }
  }

  @Test fun rejectsEveryBrokenFieldBeforeTouchingTheGpu() {
    rejects("packet_size", testPacket().copyOf(HeadPacket.HEADER_WORDS * 4 - 1))
    rejects("packet_magic", testPacket { it.putInt(0, 7) })
    rejects("packet_version", testPacket { it.putShort(4, 2) })
    rejects("packet_size", testPacket().copyOf(testPacket().size + 4))
    rejects("vertex_limit", testPacket { it.putInt(8, HeadPacket.MAX_VERTICES + 1) })
    rejects("index_limit", testPacket { it.putInt(12, 4) })
    rejects("packet_number", testPacket { it.putFloat(14 * 4, Float.NaN) })
    rejects("packet_camera", testPacket { it.putFloat(13 * 4, 120f) })
    rejects("packet_light", testPacket { it.putFloat(28 * 4, 3f) })
    rejects("packet_light", testPacket { it.putFloat(46 * 4, 0f) })
    rejects("packet_motion", testPacket { it.putFloat(48 * 4, 240f) })
    rejects("packet_position", testPacket { it.putFloat(HeadPacket.HEADER_WORDS * 4, 5f) })
    rejects("packet_normal", testPacket { it.put(HeadPacket.HEADER_WORDS * 4 + 36 + 2, 0) })
    rejects("packet_index", testPacket(indices = intArrayOf(0, 1, 3)))
  }

  @Test fun rejectsADegenerateCameraBeforeTheGpu() {
    fun camera(eye: FloatArray, target: FloatArray) = testPacket {
      eye.forEachIndexed { i, v -> it.putFloat((14 + i) * 4, v) }
      target.forEachIndexed { i, v -> it.putFloat((17 + i) * 4, v) }
    }
    // El ojo sobre el objetivo, encima, debajo o a menos de 1 mm: la vista daría NaN y la cabeza no se vería.
    rejects("packet_camera", camera(floatArrayOf(0f, 0.2f, 0f), floatArrayOf(0f, 0.2f, 0f)))
    rejects("packet_camera", camera(floatArrayOf(0f, 3f, 0f), floatArrayOf(0f, 0f, 0f)))
    rejects("packet_camera", camera(floatArrayOf(0f, -3f, 0f), floatArrayOf(0f, 0f, 0f)))
    rejects("packet_camera", camera(floatArrayOf(0.0005f, 0f, 0f), floatArrayOf(0f, 0f, 0f)))
    rejects("packet_camera", camera(floatArrayOf(0.002f, 3f, 0f), floatArrayOf(0f, 0f, 0f)))
    // Casi en vertical, pero del lado bueno del umbral: se acepta y la matriz sale finita.
    val steep = HeadPacket.parse(camera(floatArrayOf(0.01f, 3f, 0f), floatArrayOf(0f, 0f, 0f)))
    val out = FloatArray(16)
    HeadMath.viewProjection(steep.camera, 1.0, out)
    assertTrue(out.all { it.isFinite() })
  }

  @Test fun everyAcceptedCameraGivesAFiniteView() {
    val out = FloatArray(16)
    var rejected = 0
    for (x in listOf(-2f, 0f, 0.3f)) for (y in listOf(-2f, 0f, 0.5f, 2f)) for (z in listOf(-3f, 0f, 3f)) {
      val data = testPacket { it.putFloat(14 * 4, x); it.putFloat(15 * 4, y); it.putFloat(16 * 4, z) }
      val head = try {
        HeadPacket.parse(data)
      } catch (e: HeadPacketException) {
        assertEquals("packet_camera", e.code)
        rejected++
        continue
      }
      for (aspect in listOf(0.5, 1.0, 2.0)) {
        HeadMath.viewProjection(head.camera, aspect, out)
        assertTrue("($x, $y, $z)", out.all { it.isFinite() })
      }
    }
    // Solo x = z = 0: el ojo sobre el objetivo o en su vertical.
    assertEquals(4, rejected)
  }

  @Test fun capsAreTheSameAsJs() {
    assertEquals(108, HeadPacket.HEADER_WORDS)
    assertEquals(108 * 4 + 8192 * 20 + 12288 * 2, HeadPacket.MAX_BYTES)
    assertEquals(251_800, HeadPacket.MAX_BASE64)
  }
}
