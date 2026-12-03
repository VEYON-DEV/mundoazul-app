package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class HintProjectionTest {
  private val control = ScreenRect(840, 2050, 1040, 2250)

  @Test fun usesTheOverlaysRealOriginInsteadOfAssumingTheScreenCorner() {
    assertEquals(ScreenRect(834, 2044, 1046, 2256), HintProjection.project(control, 0, 0, 1080, 2400, 6))
    // Same physical control, overlay laid out below an 80 px status bar.
    assertEquals(ScreenRect(834, 1964, 1046, 2176), HintProjection.project(control, 0, 80, 1080, 2320, 6))
  }

  @Test fun clipsThePaddingToTheViewAndRefusesWhatFallsOutsideIt() {
    assertEquals(ScreenRect(0, 0, 46, 46), HintProjection.project(ScreenRect(0, 0, 40, 40), 0, 0, 1080, 2400, 6))
    assertNull(HintProjection.project(control, 0, 0, 1080, 2000, 6))
    assertNull(HintProjection.project(ScreenRect(10, 10, 10, 50), 0, 0, 1080, 2400, 6))
    assertNull(HintProjection.project(control, 0, 0, 0, 0, 6))
  }
}
