package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class CompanionHoldGestureTest {
  @Test fun holdingArmsOnceAndReleaseFinishesOnce() {
    val gesture = CompanionHoldGesture()
    assertTrue(gesture.press(0f, 0f, 0).isEmpty())
    assertTrue(gesture.advance(299).isEmpty())
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.BEGIN)), gesture.advance(300))
    assertTrue(gesture.advance(400).isEmpty())
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.END)), gesture.release(500))
    assertTrue(gesture.release(501).isEmpty())
  }
  @Test fun draggingBeforeArmingNeverStartsCapture() {
    val gesture = CompanionHoldGesture()
    gesture.press(10f, 20f, 0)
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.DRAG, 20f, 10f)), gesture.move(30f, 30f, 100))
    assertTrue(gesture.advance(1000).isEmpty())
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.DRAG, 5f, 5f)), gesture.move(35f, 35f, 1100))
    assertTrue(gesture.release(1200).isEmpty())
  }
  @Test fun movingIntoCancelZoneAfterArmingCancelsPermanentlyUntilRelease() {
    val gesture = CompanionHoldGesture()
    gesture.press(0f, 100f, 0); gesture.advance(300)
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.CANCEL)), gesture.move(0f, 0f, 400))
    assertTrue(gesture.move(0f, 100f, 500).isEmpty())
    assertTrue(gesture.advance(600).isEmpty())
    assertTrue(gesture.release(700).isEmpty())
    gesture.press(0f, 0f, 800)
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.BEGIN)), gesture.advance(1100))
  }
  @Test fun topEdgeCanCancelDownwardsWithoutChangingTheHoldThreshold() {
    val gesture = CompanionHoldGesture()
    gesture.press(20f, 30f, 0, cancelDown = true); gesture.advance(300)
    assertTrue(gesture.move(20f, 109f, 310).isEmpty())
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.CANCEL)), gesture.move(20f, 110f, 320))
    assertTrue(gesture.release(350).isEmpty())
    gesture.press(20f, 150f, 500); gesture.advance(800)
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.CANCEL)), gesture.move(20f, 70f, 810))
  }
  @Test fun cancellationOrDisposalNeverSendsCapturedSpeech() {
    val gesture = CompanionHoldGesture()
    gesture.press(0f, 0f, 0); gesture.advance(300)
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.CANCEL)), gesture.cancel())
    assertTrue(gesture.release(400).isEmpty())
    assertTrue(gesture.cancel().isEmpty())
  }
  @Test fun quickTapOffersExplicitToggleAndALateTimerCannotArmIt() {
    val gesture = CompanionHoldGesture()
    gesture.press(0f, 0f, 0)
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.TOGGLE)), gesture.release(100))
    assertTrue(gesture.advance(300).isEmpty())
  }
  @Test fun aDelayedTimerStillAccountsForARealHeldPress() {
    val gesture = CompanionHoldGesture()
    gesture.press(0f, 0f, 0)
    assertEquals(listOf(CompanionGestureEffect(CompanionGestureAction.BEGIN), CompanionGestureEffect(CompanionGestureAction.END)), gesture.release(400))
  }
}
