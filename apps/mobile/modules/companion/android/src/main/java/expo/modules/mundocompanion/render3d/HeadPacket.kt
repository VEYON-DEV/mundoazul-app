package expo.modules.mundocompanion.render3d

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.MessageDigest
import kotlin.math.abs
import kotlin.math.sqrt

/*
 * La cabeza 3D que arma JS (src/features/companion3d/head-packet.ts): los mismos
 * triángulos de PersonRig.head, sus luces, su cámara y la tabla de movimiento.
 * Se valida todo antes de tocar OpenGL; un paquete raro se rechaza con un código
 * fijo (sin datos del personaje) y nunca se dibuja otra cara en su lugar.
 */

/** Por qué no se pudo leer la cabeza: un código fijo, sin datos del personaje. */
class HeadPacketException(val code: String) : IllegalArgumentException(code)

/** Ángulos en radianes, tiempos en ms, lift en metros del personaje. */
class PhaseMotion(
  val fps: Float,
  val holdMs: Float,
  val settleMs: Float,
  val pitch: Float,
  val yaw: Float,
  val roll: Float,
  val pitchAmp: Float,
  val yawAmp: Float,
  val rollAmp: Float,
  val lift: Float,
  val hz: Float,
)

class HeadCamera(val fov: Float, val eye: FloatArray, val target: FloatArray, val near: Float, val far: Float)

/** Hemisferio (cielo/suelo) y tres luces direccionales: dirección hacia la luz y color lineal × intensidad. */
class HeadLights(val sky: FloatArray, val ground: FloatArray, val directions: FloatArray, val colors: FloatArray, val exposure: Float)

class HeadPacket private constructor(
  /**
   * Identificador compacto (FNV-1a de 32 bits y largo, igual que en JS) para caché y registros. No es
   * autoritativo: dos cabezas distintas pueden compartirlo. Para saber si es la misma cabeza, [sameAs].
   */
  val revision: String,
  private val digest: ByteArray,
  val vertexCount: Int,
  val indexCount: Int,
  val pivot: FloatArray,
  val camera: HeadCamera,
  val lights: HeadLights,
  val motion: Map<String, PhaseMotion>,
  /** Posiciones, normales y colores seguidos (sin intercalar), en memoria directa lista para la GPU. */
  val vertices: ByteBuffer,
  val indices: ByteBuffer,
) {
  /** Dónde empieza cada atributo dentro de [vertices]. */
  val normalOffset get() = vertexCount * 12
  val colorOffset get() = vertexCount * 16

  /** SHA-256 del paquete completo, calculado una sola vez; autoridad para CAS y caché. */
  val contentRevision: String = digest.joinToString("") { "%02x".format(it.toInt() and 0xff) }

  fun sameAs(other: HeadPacket) = MessageDigest.isEqual(digest, other.digest)

  companion object {
    const val MAGIC = 0x33485A4D // «MZH3»
    const val VERSION = 1
    const val MAX_VERTICES = 8192
    const val MAX_INDICES = 12288
    val PHASES = listOf("idle", "listening", "thinking", "talking", "error")
    private const val MOTION_FLOATS = 12
    private const val W_VERTICES = 2
    private const val W_INDICES = 3
    private const val W_MIN = 4
    private const val W_MAX = 7
    private const val W_PIVOT = 10
    private const val W_FOV = 13
    private const val W_EYE = 14
    private const val W_TARGET = 17
    private const val W_NEAR = 20
    private const val W_FAR = 21
    private const val W_SKY = 22
    private const val W_GROUND = 25
    private const val W_LIGHTS = 28
    private const val W_EXPOSURE = 46
    private const val W_PHASES = 47
    private const val W_MOTION = 48
    val HEADER_WORDS = W_MOTION + PHASES.size * MOTION_FLOATS
    val MAX_BYTES = bytes(MAX_VERTICES, MAX_INDICES)

    /** Tope del texto base64 de un paquete: se puede rechazar antes de decodificar. */
    val MAX_BASE64 = (MAX_BYTES + 2) / 3 * 4

    fun bytes(vertices: Int, indices: Int) = HEADER_WORDS * 4 + vertices * 20 + (indices * 2 + 3) / 4 * 4

    /** FNV-1a de 32 bits y largo, igual que revisionOf en JS. */
    fun revisionOf(data: ByteArray): String {
      var h = 0x811C9DC5.toInt()
      for (b in data) h = (h xor (b.toInt() and 0xFF)) * 0x01000193
      return "%08x-%x".format(h, data.size)
    }

    fun parse(data: ByteArray): HeadPacket {
      if (data.size < HEADER_WORDS * 4 || data.size > MAX_BYTES) fail("packet_size")
      val buf = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN)
      fun f32(word: Int): Float = buf.getFloat(word * 4).also { if (!it.isFinite()) fail("packet_number") }
      fun vec(word: Int) = floatArrayOf(f32(word), f32(word + 1), f32(word + 2))
      if (buf.getInt(0) != MAGIC) fail("packet_magic")
      if (buf.getShort(4).toInt() != VERSION || buf.getShort(6).toInt() != HEADER_WORDS) fail("packet_version")
      if (buf.getInt(W_PHASES * 4) != PHASES.size) fail("packet_phases")
      val vertexCount = buf.getInt(W_VERTICES * 4)
      val indexCount = buf.getInt(W_INDICES * 4)
      if (vertexCount !in 1..MAX_VERTICES) fail("vertex_limit")
      if (indexCount !in 3..MAX_INDICES || indexCount % 3 != 0) fail("index_limit")
      if (data.size != bytes(vertexCount, indexCount)) fail("packet_size")

      val min = vec(W_MIN)
      val max = vec(W_MAX)
      val pivot = vec(W_PIVOT)
      if ((min + max + pivot).any { abs(it) > 16f } || (0..2).any { min[it] > max[it] }) fail("packet_bounds")
      val camera = HeadCamera(f32(W_FOV), vec(W_EYE), vec(W_TARGET), f32(W_NEAR), f32(W_FAR))
      if (camera.fov !in 5f..90f || camera.near <= 0f || camera.far <= camera.near || camera.far > 1000f || !HeadMath.canLook(camera.eye, camera.target)) {
        fail("packet_camera")
      }
      fun light(word: Int) = vec(word).also { c -> if (c.any { it < 0f || it > 64f }) fail("packet_light") }
      fun unit(word: Int) = vec(word).also { d -> if (abs(sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) - 1f) > 1e-3f) fail("packet_light") }
      val lights = HeadLights(
        sky = light(W_SKY),
        ground = light(W_GROUND),
        directions = unit(W_LIGHTS) + unit(W_LIGHTS + 6) + unit(W_LIGHTS + 12),
        colors = light(W_LIGHTS + 3) + light(W_LIGHTS + 9) + light(W_LIGHTS + 15),
        exposure = f32(W_EXPOSURE),
      )
      if (lights.exposure <= 0f || lights.exposure > 8f) fail("packet_light")
      val motion = PHASES.mapIndexed { i, phase -> phase to motion(::f32, W_MOTION + i * MOTION_FLOATS) }.toMap()

      val start = HEADER_WORDS * 4
      val eps = 1e-4f
      for (i in 0 until vertexCount * 3) {
        val x = buf.getFloat(start + i * 4)
        if (!x.isFinite() || x < min[i % 3] - eps || x > max[i % 3] + eps) fail("packet_position")
      }
      val normals = start + vertexCount * 12
      for (i in 0 until vertexCount) {
        if (data[normals + i * 4] == 0.toByte() && data[normals + i * 4 + 1] == 0.toByte() && data[normals + i * 4 + 2] == 0.toByte()) fail("packet_normal")
      }
      val indexStart = start + vertexCount * 20
      for (i in 0 until indexCount) {
        if ((buf.getShort(indexStart + i * 2).toInt() and 0xFFFF) >= vertexCount) fail("packet_index")
      }
      return HeadPacket(
        revision = revisionOf(data),
        digest = MessageDigest.getInstance("SHA-256").digest(data),
        vertexCount = vertexCount,
        indexCount = indexCount,
        pivot = pivot,
        camera = camera,
        lights = lights,
        motion = motion,
        vertices = direct(data, start, vertexCount * 20),
        indices = direct(data, indexStart, indexCount * 2),
      )
    }

    private fun motion(f32: (Int) -> Float, w: Int): PhaseMotion {
      val m = PhaseMotion(f32(w), f32(w + 1), f32(w + 2), f32(w + 3), f32(w + 4), f32(w + 5), f32(w + 6), f32(w + 7), f32(w + 8), f32(w + 9), f32(w + 10))
      val ok = m.fps in 0f..60f && m.holdMs in 0f..120_000f && m.settleMs in 0f..5000f &&
        listOf(m.pitch, m.yaw, m.roll).all { abs(it) <= 1f } &&
        listOf(m.pitchAmp, m.yawAmp, m.rollAmp).all { abs(it) <= 0.5f } &&
        abs(m.lift) <= 0.1f && m.hz in 0f..8f
      if (!ok) fail("packet_motion")
      return m
    }

    private fun direct(data: ByteArray, offset: Int, length: Int): ByteBuffer =
      ByteBuffer.allocateDirect(length).order(ByteOrder.nativeOrder()).apply {
        put(data, offset, length)
        flip()
      }

    private fun fail(code: String): Nothing = throw HeadPacketException(code)
  }
}
