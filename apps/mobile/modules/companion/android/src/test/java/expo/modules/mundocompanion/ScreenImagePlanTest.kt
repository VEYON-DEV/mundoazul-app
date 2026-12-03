package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class ScreenImagePlanTest {
  private val portrait = ScreenGeometry(1080, 2400, 0, 420, emptyList(), null, emptyList())

  @Test fun neverPointsAtANewLabelThatWasNotVerifiableDuringTheScreenshot() {
    val timer = NodePrint(ScreenRect(80, 300, 400, 380), "android.widget.TextView", 10)
    val button = NodePrint(ScreenRect(80, 500, 900, 600), "android.widget.Button", 1)
    val field = NodePrint(ScreenRect(80, 700, 900, 800), "android.widget.EditText", 20)
    val pre = listOf(timer, button, field)
    val post = listOf(timer.copy(content = 11), button.copy(content = 2), field)
    val anchors = ScreenImagePlan.anchors(pre, post)
    assertTrue(ScreenImagePlan.sameLayout(pre, post))
    assertNotEquals(ScreenImagePlan.at(anchors, button.bounds), ScreenImagePlan.at(post, button.bounds))
    assertNotEquals(ScreenImagePlan.at(anchors, timer.bounds), ScreenImagePlan.at(post, timer.bounds))
    assertEquals(ScreenImagePlan.at(anchors, field.bounds), ScreenImagePlan.at(post, field.bounds))
    assertEquals(pre.toSet(), ScreenImagePlan.anchors(pre, pre).toSet())
  }

  @Test fun allowsLiveTimerTextButRefusesMovedOrReplacedControlsBeforeMasking() {
    val timer = NodePrint(ScreenRect(80, 300, 400, 380), "android.widget.TextView", 10)
    val field = NodePrint(ScreenRect(80, 500, 900, 600), "android.widget.EditText", 20)
    val before = listOf(timer, field)
    assertTrue(ScreenImagePlan.sameLayout(before, listOf(field, timer.copy(content = 11))))
    assertFalse(ScreenImagePlan.sameLayout(before, listOf(timer, field.copy(bounds = ScreenRect(80, 700, 900, 800)))))
    assertFalse(ScreenImagePlan.sameLayout(before, listOf(timer, field.copy(role = "android.widget.TextView"))))
    assertFalse(ScreenImagePlan.sameLayout(before, listOf(timer)))
  }

  @Test fun keepsAspectAndOrientationWithinTheImageLimitsAndNeverUpscales() {
    assertEquals(1024 to 2276, ScreenImagePlan.size(1080, 2400))
    assertEquals(1024 to 461, ScreenImagePlan.size(2400, 1080))
    assertEquals(720 to 1280, ScreenImagePlan.size(720, 1280))
    assertEquals(1024 to 2400, ScreenImagePlan.size(1024, 2400))
    assertEquals(1013 to 2400, ScreenImagePlan.size(1440, 3412))
    assertEquals(819 to 1820, ScreenImagePlan.size(1080, 2400, 0.8f))
    assertNull(ScreenImagePlan.size(4000, 100)); assertNull(ScreenImagePlan.size(0, 2400)); assertNull(ScreenImagePlan.size(1080, 2400, 0f))
    val (w, h) = ScreenImagePlan.size(1080, 2400)!!
    assertTrue(w * h <= 3_000_000)
  }

  @Test fun refusesAShotThatIsNotTheWholeScreenInTheSameOrientation() {
    assertTrue(ScreenImagePlan.matches(1080, 2400, portrait))
    assertTrue(ScreenImagePlan.matches(540, 1200, portrait))
    assertFalse(ScreenImagePlan.matches(2400, 1080, portrait))
    assertFalse(ScreenImagePlan.matches(1080, 1920, portrait))
    assertFalse(ScreenImagePlan.matches(0, 2400, portrait))
  }

  @Test fun projectsDeviceRectsOntoTheImageWithPaddingAndClipping() {
    val image = ScreenImagePlan.size(1080, 2400)!!
    val mask = ScreenImagePlan.project(ScreenRect(100, 1000, 980, 1100), 1080, 2400, image.first, image.second, 6)!!
    assertTrue(mask.left <= 89 && mask.top <= 942 && mask.right >= 935 && mask.bottom >= 1049)
    assertEquals(ScreenRect(0, 0, 10, 10), ScreenImagePlan.project(ScreenRect(0, 0, 10, 10), 1080, 2400, 1080, 2400, 0))
    assertEquals(ScreenRect(0, 0, 16, 16), ScreenImagePlan.project(ScreenRect(0, 0, 10, 10), 1080, 2400, 1080, 2400, 6))
    assertEquals(ScreenRect(1070, 2390, 1080, 2400), ScreenImagePlan.project(ScreenRect(1074, 2394, 1200, 2600), 1080, 2400, 1080, 2400, 4))
    assertNull(ScreenImagePlan.project(ScreenRect(5, 5, 5, 9), 1080, 2400, 1024, 2276, 6))
    assertNull(ScreenImagePlan.project(ScreenRect(2000, 3000, 2100, 3100), 1080, 2400, 1024, 2276, 6))
  }

  @Test fun treatsANearlyAllBlackAppAreaAsSecureButNotADarkTheme() {
    val black = IntArray(2048) { 0xFF000000.toInt() }
    assertTrue(ScreenImagePlan.blanked(black))
    val statusIcons = black.copyOf().also { for (i in 0 until 20) it[i] = 0xFFFFFFFF.toInt() }
    assertTrue(ScreenImagePlan.blanked(statusIcons))
    val darkTheme = IntArray(2048) { if (it % 7 == 0) 0xFFE9EDEF.toInt() else 0xFF0B141A.toInt() }
    assertFalse(ScreenImagePlan.blanked(darkTheme))
    val oledWithContent = black.copyOf().also { for (i in 0 until 2048 step 20) it[i] = 0xFF25D366.toInt() }
    assertFalse(ScreenImagePlan.blanked(oledWithContent))
    assertTrue(ScreenImagePlan.blanked(IntArray(10) { 0xFFFFFFFF.toInt() }))
  }

  @Test fun picksTheFirstEncodingWithinTheByteBudget() {
    val tried = ArrayList<Int>()
    val fit = ScreenImagePlan.firstWithin(ScreenImagePlan.QUALITIES) { q -> tried.add(q); ByteArray(if (q > 62) 700_000 else 500_000) }
    assertEquals(62, fit!!.first); assertEquals(500_000, fit.second.size); assertEquals(listOf(82, 72, 62), tried)
    assertNull(ScreenImagePlan.firstWithin(ScreenImagePlan.QUALITIES) { ByteArray(600_001) })
    assertNull(ScreenImagePlan.firstWithin(listOf(1, 2)) { null })
    assertEquals(600_000, ScreenImagePlan.firstWithin(listOf(1)) { ByteArray(600_000) }!!.second.size)
  }

  @Test fun comparesOnlyTheNodesUnderTheTargetCentre() {
    val root = NodePrint(ScreenRect(0, 0, 1080, 2400), "android.widget.FrameLayout", 0)
    val send = NodePrint(ScreenRect(940, 2200, 1060, 2320), "android.widget.ImageButton", 11)
    val header = NodePrint(ScreenRect(0, 80, 1080, 240), "android.widget.TextView", 5)
    val target = ScreenRect(950, 2210, 1050, 2310)
    assertEquals(setOf(root, send), ScreenImagePlan.at(listOf(root, send, header), target))
    // The typing indicator in the header changes, the send button does not: same target.
    assertEquals(ScreenImagePlan.at(listOf(root, send, header), target), ScreenImagePlan.at(listOf(root, send, header.copy(content = 6)), target))
    // Mic replaced by send, or a reordered row under the centre: changed.
    assertNotEquals(ScreenImagePlan.at(listOf(root, send), target), ScreenImagePlan.at(listOf(root, send.copy(content = 12)), target))
    assertNotEquals(ScreenImagePlan.at(listOf(root, send), target), ScreenImagePlan.at(listOf(root, send.copy(bounds = ScreenRect(940, 1900, 1060, 2020))), target))
  }
}
