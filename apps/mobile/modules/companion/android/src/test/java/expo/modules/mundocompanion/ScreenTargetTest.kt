package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

/** Play Store home: a banner carousel that turns by itself, a list and the bottom bar with «Buscar». */
class ScreenTargetTest {
  private val screen = ScreenRect(0, 0, 1080, 2400)
  private val root = NodePrint(screen, "android.widget.FrameLayout", 0)
  private val list = NodePrint(ScreenRect(0, 200, 1080, 2200), "androidx.recyclerview.widget.RecyclerView", 0)
  private val bannerA = NodePrint(ScreenRect(40, 300, 1040, 900), "android.view.View", 101)
  private val bannerB = bannerA.copy(content = 102)
  private val bar = NodePrint(ScreenRect(0, 2200, 1080, 2400), "android.widget.LinearLayout", 0)
  private val search = NodePrint(ScreenRect(432, 2210, 648, 2390), "android.widget.FrameLayout", 7)
  private val searchLabel = NodePrint(ScreenRect(480, 2330, 600, 2380), "android.widget.TextView", 8)
  private val searchHint = ScreenRect(510, 2270, 570, 2330)

  @Test fun aTurningBannerDoesNotChangeATargetOutsideIt() {
    val captured = listOf(root, list, bannerA, bar, search, searchLabel)
    val now = listOf(root, list, bannerB, bar, search, searchLabel)
    assertEquals(setOf(bar, search), ScreenImagePlan.target(captured, searchHint, screen))
    assertEquals(ScreenImagePlan.target(captured, searchHint, screen), ScreenImagePlan.target(now, searchHint, screen))
  }

  @Test fun theBannerItselfChangingIsAChangedTarget() {
    val onBanner = ScreenRect(500, 560, 560, 620)
    assertNotEquals(ScreenImagePlan.target(listOf(root, list, bannerA), onBanner, screen),
      ScreenImagePlan.target(listOf(root, list, bannerB), onBanner, screen))
  }

  @Test fun fullScreenContainersCountOnlyWhenNothingSmallerIsThere() {
    // A point on a full-screen video: only big nodes there, so they are the target.
    val video = NodePrint(ScreenRect(0, 200, 1080, 2200), "android.view.TextureView", 3)
    assertEquals(setOf(root, video), ScreenImagePlan.target(listOf(root, video), ScreenRect(500, 1000, 560, 1060), screen))
  }

  @Test fun followsARowThatScrolledAndRefusesAmbiguousOrVanishedOnes() {
    val row = NodePrint(ScreenRect(0, 1200, 1080, 1400), "android.view.ViewGroup", 0)
    val title = NodePrint(ScreenRect(200, 1220, 900, 1280), "android.widget.TextView", 55)
    val install = NodePrint(ScreenRect(880, 1250, 1040, 1350), "android.widget.Button", 9)
    val hint = ScreenRect(930, 1270, 990, 1330)
    val expected = ScreenImagePlan.target(listOf(root, list, row, title, install), hint, screen)
    assertEquals(setOf(row, install), expected)
    // The person scrolled: the row went up 300 px.
    val up = -300
    val scrolled = listOf(root, list, row.shifted(up), title.shifted(up), install.shifted(up))
    assertEquals(hint.shift(0, up), ScreenImagePlan.relocate(expected, hint, scrolled, screen))
    // Two identical rows (same button, no text on the row): which one is unknowable, so nothing is drawn.
    val twin = listOf(root, list, row.shifted(up), install.shifted(up), row.shifted(200), install.shifted(200))
    assertNull(ScreenImagePlan.relocate(expected, hint, twin, screen))
    // Scrolled away: gone.
    assertNull(ScreenImagePlan.relocate(expected, hint, listOf(root, list), screen))
    // Something new on top at the new spot: not the same target any more.
    val dialog = NodePrint(ScreenRect(700, 900, 1060, 1100), "android.widget.Button", 77)
    assertNull(ScreenImagePlan.relocate(expected, hint, scrolled + dialog, screen))
  }

  @Test fun neverRelocatesAFullScreenTargetOrOffTheScreen() {
    assertNull(ScreenImagePlan.relocate(setOf(root), ScreenRect(500, 500, 560, 560), listOf(root), screen))
    val chip = NodePrint(ScreenRect(20, 220, 220, 300), "android.widget.Button", 4)
    val hint = ScreenRect(90, 230, 150, 290)
    assertNull(ScreenImagePlan.relocate(setOf(chip), hint, listOf(root, chip.shifted(-250)), screen))
  }

  @Test fun masksHoldDuringAnimationUnlessAPasswordFieldIsOnScreen() {
    val moving = listOf(root, bannerA)
    val moved = listOf(root, bannerA.copy(bounds = bannerA.bounds.shift(-200, 0)))
    assertTrue(ScreenImagePlan.masksHold(ScreenScan(moving, emptyList(), true), ScreenScan(moved, emptyList(), true)))
    val password = ScreenRect(80, 1500, 1000, 1600)
    assertFalse(ScreenImagePlan.masksHold(ScreenScan(moving, listOf(password), true), ScreenScan(moved, listOf(password), true)))
    assertTrue(ScreenImagePlan.masksHold(ScreenScan(moving, listOf(password), true), ScreenScan(moving, listOf(password), true)))
    assertFalse(ScreenImagePlan.masksHold(ScreenScan(moving, emptyList(), true), ScreenScan(moving, listOf(password), true)))
  }

  private fun NodePrint.shifted(dy: Int) = copy(bounds = bounds.shift(0, dy))
}
