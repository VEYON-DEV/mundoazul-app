package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class ObservationGeometryTest {
  private val geometry = ScreenGeometry(1080, 2400, 0, 420, listOf(ScreenRect(0, 0, 1080, 80)), null, emptyList())
  private val window = ScreenRect(0, 80, 1080, 2320)
  private val rect = ScreenRect(840, 2050, 1040, 2250)
  @Test fun acceptsOnlyCurrentWindowGeometryAndAnUnexpiredObservation() {
    val authority = ObservationAuthority()
    val frame = authority.publish("observation", 0, "example.app", 7, window, geometry, 100)!!
    fun valid(g: ScreenGeometry = geometry, app: String = "example.app", windowId: Int = 7, revision: Long = 0, id: String = "observation", now: Long = 100, r: ScreenRect = rect) =
      authority.validate(id, revision, app, windowId, window, g, r, now)
    assertTrue(valid()); assertFalse(valid(id = "other")); assertFalse(valid(windowId = 8)); assertFalse(valid(app = "other.app"))
    assertFalse(valid(revision = 1)); assertFalse(valid(now = frame.expiresAt)); assertFalse(valid(r = ScreenRect(1100, 2000, 1200, 2200)))
    assertFalse(valid(g = geometry.copy(rotation = 1))); assertFalse(valid(g = geometry.copy(densityDpi = 480)))
    assertFalse(valid(g = geometry.copy(keyboard = ScreenRect(0, 1800, 1080, 2400))))
    authority.invalidate(); assertFalse(valid()); assertNull(authority.publish("late", 0, "example.app", 7, window, geometry, 101))
  }
  @Test fun pixelFramesExportTheWholeScreenLiveThirtySecondsAndAcceptDeviceRectsOutsideTheAppWindow() {
    val authority = ObservationAuthority()
    val keyboard = ScreenRect(0, 2330, 200, 2390)
    val frame = authority.publish("pixels", 0, "any.app", 7, window, geometry, 100, pixels = true)!!
    assertTrue(frame.pixels); assertEquals(geometry.screen, frame.window); assertEquals(window, frame.appWindow)
    assertEquals(100 + ObservationAuthority.PIXEL_TTL_MS, frame.expiresAt); assertEquals(30000L, frame.validForMs)
    fun valid(r: ScreenRect = rect, bounds: ScreenRect = window, now: Long = 100, app: String = "any.app", g: ScreenGeometry = geometry) =
      authority.validate("pixels", 0, app, 7, bounds, g, r, now)
    assertTrue(valid()); assertTrue(valid(r = keyboard)); assertTrue(valid(now = 100 + 29999))
    assertFalse(valid(now = 100 + 30000)); assertFalse(valid(bounds = geometry.screen)); assertFalse(valid(app = "other.app"))
    assertFalse(valid(r = ScreenRect(1000, 2300, 1100, 2400))); assertFalse(valid(g = geometry.copy(rotation = 1)))
    // A node frame keeps its 15 s lease and its app-window fence.
    val nodes = authority.publish("nodes", 0, "com.whatsapp", 7, window, geometry, 100)!!
    assertFalse(nodes.pixels); assertEquals(window, nodes.window); assertEquals(15000L, nodes.validForMs)
    assertFalse(authority.validate("nodes", 0, "com.whatsapp", 7, window, geometry, keyboard, 100))
  }
  @Test fun projectsPhysicalCoordinatesUsingTheActualOverlayOrigin() {
    assertEquals(ScreenRect(840, 1970, 1040, 2170), rect.local(0, 80))
    assertFalse(ScreenRect(0, 0, 0, 0).inside(geometry.screen))
    assertFalse(ScreenRect(-1, 80, 30, 100).inside(geometry.screen))
  }
}
