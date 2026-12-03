package expo.modules.mundocompanion

import expo.modules.mundocompanion.CompanionGestureAction.BEGIN
import expo.modules.mundocompanion.CompanionGestureAction.CANCEL
import expo.modules.mundocompanion.CompanionGestureAction.DRAG
import expo.modules.mundocompanion.CompanionGestureAction.END
import expo.modules.mundocompanion.CompanionGestureAction.TOGGLE
import org.junit.Assert.*
import org.junit.Test

class CompanionFaceTouchTest {
  private val effects = mutableListOf<CompanionGestureAction>()
  private val timers = mutableListOf<Long>()
  private var cleared = 0
  private val touch = CompanionFaceTouch({ timers.add(it) }, { cleared++ }, { effects.add(it.action) })

  @Test fun theNativeTimerArmsAtHoldMsAndReleaseEndsOnce() {
    touch.down(0f, 0f, 0)
    assertEquals(listOf(CompanionHoldGesture.HOLD_MS), timers)
    assertTrue(touch.pressing)
    touch.timer(300)
    touch.up(900)
    touch.up(901)
    assertEquals(listOf(BEGIN, END), effects)
    assertEquals(1, cleared)
    assertFalse(touch.pressing)
  }

  @Test fun aQuickTapListensAndALateTimerCannotArmIt() {
    touch.down(0f, 0f, 0)
    touch.up(120)
    touch.timer(300)
    assertEquals(listOf(TOGGLE), effects)
  }

  @Test fun draggingBeforeArmingMovesTheFaceAndNeverCaptures() {
    touch.down(10f, 10f, 0)
    touch.move(30f, 10f, 100)
    touch.move(30f, 25f, 150)
    touch.timer(300)
    touch.move(40f, 25f, 400)
    touch.up(500)
    assertEquals(listOf(DRAG, DRAG, DRAG), effects)
    assertEquals(30f, touch.dragX, 0f)
    assertEquals(15f, touch.dragY, 0f)
  }

  @Test fun afterArmingTheFaceStaysAndSlidingUpCancelsWithoutSending() {
    touch.down(0f, 200f, 0)
    touch.timer(300)
    touch.move(30f, 200f, 350)
    touch.move(0f, 100f, 400)
    assertFalse(touch.pressing)
    touch.up(500)
    assertEquals(listOf(BEGIN, CANCEL), effects)
    assertEquals(0f, touch.dragX, 0f)
  }

  @Test fun aSecondFingerCancelsTheHoldAndTheRestOfThatTouchIsIgnored() {
    touch.down(0f, 0f, 0)
    touch.timer(300)
    touch.cancel()
    touch.move(0f, 50f, 400)
    touch.up(500)
    assertEquals(listOf(BEGIN, CANCEL), effects)
  }

  @Test fun hidingBeforeArmingIsSilentAndClearsTheTimer() {
    touch.down(0f, 0f, 0)
    touch.cancel()
    touch.timer(300)
    assertTrue(effects.isEmpty())
    assertEquals(1, cleared)
  }

  @Test fun aNewTouchWithoutReleaseCancelsTheStaleHoldFirst() {
    touch.down(0f, 0f, 0)
    touch.timer(300)
    touch.down(5f, 5f, 1000)
    touch.timer(1300)
    touch.up(1400)
    assertEquals(listOf(BEGIN, CANCEL, BEGIN, END), effects)
  }

  @Test fun disablingDuringAHoldCancelsOnceAndIgnoresLaterTouches() {
    touch.down(0f, 0f, 0)
    touch.timer(300)
    touch.disable()
    assertEquals(listOf(BEGIN, CANCEL), effects)
    assertEquals(1, cleared)
    touch.disable()
    touch.down(0f, 0f, 1000)
    touch.timer(1300)
    touch.up(1400)
    assertEquals(listOf(BEGIN, CANCEL), effects)
    assertEquals(listOf(CompanionHoldGesture.HOLD_MS), timers)
    assertFalse(touch.enabled)
  }

  @Test fun nearTheTopTheHoldCancelsSlidingDownNotUp() {
    assertTrue(CompanionFaceTouch.cancelDown(roomAbove = 40f, roomBelow = 600f))
    assertFalse(CompanionFaceTouch.cancelDown(roomAbove = 80f, roomBelow = 600f))
    // Sin espacio en ninguno de los dos lados se queda con el que tenga más.
    assertFalse(CompanionFaceTouch.cancelDown(roomAbove = 60f, roomBelow = 50f))
    touch.down(0f, 20f, 0, cancelDown = true)
    touch.timer(300)
    touch.move(0f, -80f, 350)
    assertEquals(listOf(BEGIN), effects)
    touch.move(0f, 100f, 400)
    touch.up(500)
    assertEquals(listOf(BEGIN, CANCEL), effects)
  }

  @Test fun theDirectionBelongsToOneTouchOnly() {
    touch.down(0f, 20f, 0, cancelDown = true)
    touch.up(100)
    touch.down(0f, 300f, 200)
    touch.timer(500)
    touch.move(0f, 400f, 550)
    touch.move(0f, 220f, 600)
    assertEquals(listOf(TOGGLE, BEGIN, CANCEL), effects)
  }
}
