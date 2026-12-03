package expo.modules.mundocompanion

internal enum class FocusDecision { WAIT, START, CANCEL, EXPIRED }

/** Permission results may precede resume/focus. A pending tap is valid for 2s only. */
internal class CompanionFocusWait(now: Long) {
  private val deadline = now + 2000
  fun decide(now: Long, requested: Boolean, resumed: Boolean, focused: Boolean): FocusDecision = when {
    !requested -> FocusDecision.CANCEL
    now >= deadline -> FocusDecision.EXPIRED
    resumed && focused -> FocusDecision.START
    else -> FocusDecision.WAIT
  }
}
