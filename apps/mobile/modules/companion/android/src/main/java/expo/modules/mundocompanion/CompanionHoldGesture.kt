package expo.modules.mundocompanion

internal enum class CompanionGestureAction { BEGIN, END, CANCEL, TOGGLE, DRAG }
internal data class CompanionGestureEffect(val action: CompanionGestureAction, val dx: Float = 0f, val dy: Float = 0f)

/** Native timing policy only. The UI applies movement; the microphone owner applies capture effects.
 * Coordinates and thresholds are dp. The caller schedules advance at HOLD_MS using a native clock.
 */
internal class CompanionHoldGesture(private val slop: Float = 8f, private val cancelDistance: Float = 80f) {
  private enum class Phase { IDLE, PRESSED, ARMED, DRAGGING, CANCELLED }
  private var phase = Phase.IDLE
  private var cancelDown = false
  private var pressedAt = 0L
  private var originX = 0f
  private var originY = 0f
  private var lastX = 0f
  private var lastY = 0f

  companion object { const val HOLD_MS = 300L }

  init { require(slop.isFinite() && slop > 0 && cancelDistance.isFinite() && cancelDistance > slop) }

  fun press(x: Float, y: Float, now: Long, cancelDown: Boolean = false): List<CompanionGestureEffect> {
    if (phase != Phase.IDLE || !x.isFinite() || !y.isFinite()) return emptyList()
    phase = Phase.PRESSED
    pressedAt = now
    this.cancelDown = cancelDown
    originX = x; originY = y; lastX = x; lastY = y
    return emptyList()
  }

  fun advance(now: Long): List<CompanionGestureEffect> {
    if (phase != Phase.PRESSED || now < pressedAt || now - pressedAt < HOLD_MS) return emptyList()
    phase = Phase.ARMED
    return listOf(CompanionGestureEffect(CompanionGestureAction.BEGIN))
  }

  fun move(x: Float, y: Float, now: Long): List<CompanionGestureEffect> {
    if (!x.isFinite() || !y.isFinite()) return cancel()
    val effects = advance(now).toMutableList()
    when (phase) {
      Phase.PRESSED -> {
        val dx = x - originX; val dy = y - originY
        if (dx * dx + dy * dy > slop * slop) {
          phase = Phase.DRAGGING
          effects.add(CompanionGestureEffect(CompanionGestureAction.DRAG, dx, dy))
        }
      }
      Phase.DRAGGING -> effects.add(CompanionGestureEffect(CompanionGestureAction.DRAG, x - lastX, y - lastY))
      Phase.ARMED -> if ((if (cancelDown) y - originY else originY - y) >= cancelDistance) {
        phase = Phase.CANCELLED
        effects.add(CompanionGestureEffect(CompanionGestureAction.CANCEL))
      }
      else -> Unit
    }
    lastX = x; lastY = y
    return effects
  }

  fun release(now: Long): List<CompanionGestureEffect> {
    val effects = advance(now).toMutableList()
    when (phase) {
      Phase.ARMED -> effects.add(CompanionGestureEffect(CompanionGestureAction.END))
      Phase.PRESSED -> effects.add(CompanionGestureEffect(CompanionGestureAction.TOGGLE))
      else -> Unit
    }
    phase = Phase.IDLE
    return effects
  }

  fun cancel(): List<CompanionGestureEffect> {
    val effects = if (phase == Phase.ARMED) listOf(CompanionGestureEffect(CompanionGestureAction.CANCEL)) else emptyList()
    phase = Phase.IDLE
    return effects
  }
}
