package expo.modules.mundocompanion

import org.junit.Assert.assertEquals
import org.junit.Test

class CompanionFocusWaitTest {
  @Test fun permissionResultCanPrecedeBothResumeAndFocus() {
    val wait = CompanionFocusWait(100)
    assertEquals(FocusDecision.WAIT, wait.decide(110, true, false, false))
    assertEquals(FocusDecision.WAIT, wait.decide(150, true, true, false))
    assertEquals(FocusDecision.START, wait.decide(180, true, true, true))
  }
  @Test fun cancellationCannotBeRevivedByLateFocus() {
    assertEquals(FocusDecision.CANCEL, CompanionFocusWait(100).decide(200, false, true, true))
  }
  @Test fun returningAfterTheDeadlineNeverStartsAnOldRequest() {
    assertEquals(FocusDecision.EXPIRED, CompanionFocusWait(100).decide(2100, true, true, true))
  }
}
