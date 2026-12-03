package expo.modules.mundocompanion

/**
 * Un toque sobre la cara, de bajar el dedo a soltarlo: el temporizador nativo,
 * un segundo dedo, cancelar y apagar. Las reglas de mantener, arrastrar y
 * cancelar son de [CompanionHoldGesture]; aquí solo le llegan los eventos en
 * orden y se cierra cada toque una sola vez. Sin Android: coordenadas en dp y
 * el reloj del llamador (el de los MotionEvent, SystemClock.uptimeMillis).
 */
internal class CompanionFaceTouch(
  private val schedule: (delayMs: Long) -> Unit,
  private val unschedule: () -> Unit,
  private val onEffect: (CompanionGestureEffect) -> Unit,
) {
  private val gesture = CompanionHoldGesture(cancelDistance = CANCEL_DP)
  private var tracking = false
  private var settled = false

  /** false cuando la cabeza no se puede mostrar: ya no se captura nada desde la cara. */
  var enabled = true
    private set

  /** Arrastre total (dp) desde que bajó el dedo; solo cambia antes de armar. */
  var dragX = 0f
    private set
  var dragY = 0f
    private set

  /** El dedo sigue en la cara sin arrastrar ni haber cancelado: se ve presionada. */
  val pressing get() = tracking && !settled

  /** `cancelDown`: este toque cancela deslizando hacia abajo (arriba no caben [CANCEL_DP]); fijo hasta soltar. */
  fun down(x: Float, y: Float, now: Long, cancelDown: Boolean = false) {
    cancel()
    if (!enabled) return
    tracking = true
    settled = false
    dragX = 0f
    dragY = 0f
    gesture.press(x, y, now, cancelDown)
    schedule(CompanionHoldGesture.HOLD_MS)
  }

  fun move(x: Float, y: Float, now: Long) {
    if (tracking) dispatch(gesture.move(x, y, now))
  }

  /** Venció el temporizador: arma si el dedo sigue quieto. Uno tardío no hace nada. */
  fun timer(now: Long) {
    if (tracking) dispatch(gesture.advance(now))
  }

  fun up(now: Long) {
    if (tracking) finish(gesture.release(now))
  }

  /** ACTION_CANCEL, un segundo dedo, ocultar o desmontar: nunca termina como hablar. */
  fun cancel() {
    if (tracking) finish(gesture.cancel())
  }

  fun disable() {
    enabled = false
    cancel()
  }

  private fun finish(effects: List<CompanionGestureEffect>) {
    tracking = false
    unschedule()
    dispatch(effects)
  }

  companion object {
    /** Lo que hay que deslizar para cancelar (dp), el mismo tope del gesto. */
    const val CANCEL_DP = 80f

    /** Cancelar hacia abajo solo cuando arriba no caben [CANCEL_DP] útiles y abajo hay más espacio. */
    fun cancelDown(roomAbove: Float, roomBelow: Float) = roomAbove < CANCEL_DP && roomBelow > roomAbove
  }

  private fun dispatch(effects: List<CompanionGestureEffect>) = effects.forEach { effect ->
    when (effect.action) {
      CompanionGestureAction.DRAG -> {
        dragX += effect.dx
        dragY += effect.dy
        settled = true
      }
      CompanionGestureAction.CANCEL -> settled = true
      else -> Unit
    }
    onEffect(effect)
  }
}
