package expo.modules.mundocompanion.render3d

import org.junit.Assert.*
import org.junit.Test

class HeadLifecycleTest {
  private class Surface(val name: String) {
    override fun toString() = name
  }

  /** Un dibujante sin GPU: anota lo que recibe y su retiro termina cuando la prueba lo dice (el hilo viejo). */
  private class Drawer(val surface: Surface, val width: Int, val height: Int, val fail: (String) -> Unit, val sync: Boolean) : HeadDrawer {
    val packets = mutableListOf<HeadPacket>()
    val states = mutableListOf<HeadState>()
    val sizes = mutableListOf<Pair<Int, Int>>()
    var retires = 0
    var finished = false
    private var done: (() -> Unit)? = null

    override fun setPacket(next: HeadPacket) {
      packets += next
    }

    override fun setState(next: HeadState) {
      states += next
    }

    override fun resize(width: Int, height: Int) {
      sizes += width to height
    }

    override fun retire(done: () -> Unit) {
      retires++
      this.done = done
      if (sync) finish()
    }

    /** Su hilo ya soltó la superficie EGL. */
    fun finish() {
      val then = checkNotNull(done) { "$surface: termina sin haberse retirado" }
      check(!finished)
      finished = true
      then()
    }
  }

  private class Harness(val syncRetire: Boolean = false) {
    val drawers = mutableListOf<Drawer>()
    val released = mutableListOf<Surface>()
    val unavailable = mutableListOf<String>()
    var phase = "idle"
    val life = HeadLifecycle<Surface>(
      start = { surface, width, height, fail ->
        // Nunca dos dibujantes conectados a la vez: el anterior ya soltó su superficie EGL.
        check(drawers.all { it.finished }) { "otro dibujante sigue conectado" }
        Drawer(surface, width, height, fail, syncRetire).also { drawers += it }
      },
      releaseSurface = { released += it },
      state = { HeadState(phase, false, 1, false) },
      onUnavailable = { unavailable += it },
    )
    val last get() = drawers.last()
  }

  private val head = HeadPacket.parse(testPacket())
  private val s1 = Surface("s1")
  private val s2 = Surface("s2")

  @Test fun hidingRetiresTheDrawerAndShowingRebuildsItWithTheSameHead() {
    val h = Harness()
    h.life.setPacket(head)
    h.life.surfaceAvailable(s1, 160, 160)
    val first = h.last
    assertSame(head, first.packets.single())

    h.phase = "talking"
    h.life.setShown(false)
    assertEquals(1, first.retires)
    first.finish()
    assertEquals(1, h.drawers.size)
    assertTrue(h.released.isEmpty()) // La superficie sigue siendo de la vista.

    h.life.setShown(true)
    val second = h.last
    assertNotSame(first, second)
    assertSame(s1, second.surface)
    assertSame(head, second.packets.single())
    assertEquals(HeadState("talking", false, 1, false), second.states.single())
  }

  @Test fun showingWaitsUntilThePreviousThreadLetsGoOfTheSurface() {
    val h = Harness()
    h.life.setPacket(head)
    h.life.surfaceAvailable(s1, 160, 160)
    val first = h.last
    h.life.setShown(false)
    h.life.setShown(true)
    h.life.setShown(false)
    h.life.setShown(true)
    assertEquals(1, h.drawers.size)
    assertEquals(1, first.retires)

    first.finish()
    assertEquals(2, h.drawers.size)
    assertSame(head, h.last.packets.single())
  }

  @Test fun hiddenBeforeTheSurfaceNeverStartsADrawer() {
    val h = Harness()
    h.life.setShown(false)
    h.life.setPacket(head)
    h.life.surfaceAvailable(s1, 160, 160)
    assertTrue(h.drawers.isEmpty())
    assertTrue(h.life.surfaceDestroyed(s1))
    assertTrue(h.released.isEmpty())
  }

  @Test fun theSurfaceOfARetiringDrawerIsReleasedOnlyAfterItsThreadFinishes() {
    val h = Harness()
    h.life.surfaceAvailable(s1, 160, 160)
    val first = h.last
    h.life.setShown(false)
    assertFalse(h.life.surfaceDestroyed(s1))
    assertTrue(h.released.isEmpty())

    // Vuelve otra superficie y se va sin que nadie la use: es de la vista.
    h.life.setShown(true)
    h.life.surfaceAvailable(s2, 160, 160)
    assertEquals(1, h.drawers.size)
    assertTrue(h.life.surfaceDestroyed(s2))

    first.finish()
    assertEquals(listOf(s1), h.released)
    assertEquals(1, h.drawers.size)
  }

  @Test fun destroyingTheSurfaceUnderAnActiveDrawerRetiresItFirst() {
    val h = Harness()
    h.life.surfaceAvailable(s1, 160, 160)
    val first = h.last
    assertFalse(h.life.surfaceDestroyed(s1))
    assertEquals(1, first.retires)
    assertTrue(h.released.isEmpty())

    h.life.surfaceAvailable(s2, 200, 120)
    assertEquals(1, h.drawers.size)
    first.finish()
    assertEquals(listOf(s1), h.released)
    assertSame(s2, h.last.surface)
    assertEquals(200 to 120, h.last.width to h.last.height)
  }

  @Test fun aRetireThatEndsAtOnceLeavesTheSurfaceToTheView() {
    val h = Harness(syncRetire = true)
    h.life.surfaceAvailable(s1, 160, 160)
    assertTrue(h.life.surfaceDestroyed(s1))
    assertTrue(h.released.isEmpty())
    assertTrue(h.last.finished)
  }

  @Test fun aFailureIsReportedOnceAndNothingIsRebuilt() {
    val h = Harness()
    h.life.setPacket(head)
    h.life.surfaceAvailable(s1, 160, 160)
    val first = h.last
    first.fail("egl_lost")
    first.fail("egl_lost")
    assertEquals(listOf("egl_lost"), h.unavailable)
    assertEquals(1, first.retires)
    assertTrue(h.life.stopped)

    first.finish()
    h.life.setShown(false)
    h.life.setShown(true)
    h.life.setPacket(HeadPacket.parse(testPacket(vertices = 4)))
    assertEquals(1, h.drawers.size)
    assertEquals(1, first.packets.size)
    assertEquals(listOf("egl_lost"), h.unavailable)
  }

  @Test fun nothingIsReportedAfterRelease() {
    val h = Harness()
    h.life.surfaceAvailable(s1, 160, 160)
    val first = h.last
    h.life.stop()
    h.life.stop()
    assertEquals(1, first.retires)
    first.fail("egl_unavailable")
    first.finish()
    h.life.setShown(false)
    h.life.setShown(true)
    assertTrue(h.unavailable.isEmpty())
    assertEquals(1, h.drawers.size)
    assertTrue(h.life.surfaceDestroyed(s1))
  }

  @Test fun aLateFailureFromARetiredDrawerIsIgnored() {
    val h = Harness()
    h.life.surfaceAvailable(s1, 160, 160)
    val first = h.last
    h.life.setShown(false)
    first.fail("egl_lost") // Mientras se retira.
    first.finish()
    h.life.setShown(true)
    val second = h.last
    first.fail("egl_lost") // Ya reemplazado.
    assertTrue(h.unavailable.isEmpty())
    assertFalse(h.life.stopped)

    second.fail("gl_program")
    assertEquals(listOf("gl_program"), h.unavailable)
  }

  @Test fun onlyNewBytesReachTheDrawerAndTheLatestSizeAndStateSurviveARebuild() {
    val h = Harness()
    h.life.surfaceAvailable(s1, 160, 160)
    val first = h.last
    h.life.setPacket(head)
    h.life.setPacket(HeadPacket.parse(testPacket()))
    assertEquals(1, first.packets.size)
    val other = HeadPacket.parse(testPacket(vertices = 4))
    h.life.setPacket(other)
    assertEquals(2, first.packets.size)

    h.life.resize(320, 180)
    assertEquals(listOf(320 to 180), first.sizes)
    h.life.update(HeadState("listening", true, -1, false))
    assertEquals(HeadState("listening", true, -1, false), first.states.last())

    h.life.setShown(false)
    h.life.update(HeadState("thinking", false, -1, false)) // Oculta: no hay a quién mandarlo.
    assertEquals(2, first.states.size)
    first.finish()
    h.phase = "thinking"
    h.life.setShown(true)
    val second = h.last
    assertSame(other, second.packets.single())
    assertEquals(320 to 180, second.width to second.height)
    assertEquals("thinking", second.states.single().phase)
    assertFalse(second.states.single().restart)
  }
}
