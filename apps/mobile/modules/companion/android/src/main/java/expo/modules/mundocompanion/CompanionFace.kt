package expo.modules.mundocompanion

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.BitmapFactory
import android.graphics.Typeface
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import expo.modules.mundocompanion.CompanionPalette.AZUL
import expo.modules.mundocompanion.CompanionPalette.AZUL_HONDO
import expo.modules.mundocompanion.CompanionPalette.ERROR
import expo.modules.mundocompanion.CompanionPalette.ERROR_SOFT
import expo.modules.mundocompanion.CompanionPalette.LINE
import expo.modules.mundocompanion.CompanionPalette.PAPER
import expo.modules.mundocompanion.CompanionPalette.PRESS
import expo.modules.mundocompanion.CompanionPalette.SOL
import expo.modules.mundocompanion.render3d.Head3dView
import expo.modules.mundocompanion.render3d.HeadPacket
import kotlin.math.roundToInt

private const val TAG = "CompanionFace"

/** Cada retrato: el mismo tope de base64 que el módulo y un PNG cuadrado chico (JS los manda de 192 px). */
private const val MAX_BASE64 = 200_000
private const val MAX_SIDE = 256

/** Cómo se ve cada momento: palabra para el lector (nunca solo el color), borde, retrato y qué hace tocarlo. */
private class Look(val word: String, val ring: Int, val portrait: String, val tap: String)

private val POSES = listOf("idle", "listening", "thinking", "talking")

private val LOOKS = mapOf(
  "idle" to Look("Listo para ayudarte", LINE, "idle", "hablarle"),
  "listening" to Look("Te escucho", AZUL, "listening", "terminar de hablar"),
  "thinking" to Look("Pensando", SOL, "thinking", "interrumpir y hablarle"),
  "talking" to Look("Hablando", AZUL_HONDO, "talking", "interrumpir y hablarle"),
  "error" to Look(CompanionFace.PROBLEM, ERROR, "idle", "intentar otra vez"),
)

// Acciones propias de TalkBack: ids de recurso del sistema que no son acciones estándar.
private const val SHOW_OPTIONS = android.R.id.button1
private const val MOVE_ACROSS = android.R.id.button2
private const val MOVE_UPDOWN = android.R.id.button3
private const val CANCEL_TALK = android.R.id.closeButton

/**
 * La cara de tu personaje en la ventana: su cabeza 3D viva o, en la ruta
 * anterior, sus cuatro retratos, dentro de una tarjeta con el borde del
 * momento. Mantenerla 300 ms habla, soltar termina y deslizar hacia arriba
 * cancela (hacia abajo si arriba no caben 80 dp); arrastrarla antes de armar
 * la mueve y un toque corto (o el doble toque de TalkBack) escucha. Si la cabeza no se puede dibujar, la quita,
 * muestra un aviso sin cara y deja de capturar. Solo desde el hilo principal.
 */
internal class CompanionFace(
  private val ui: Context,
  private val main: Handler,
  head3d: HeadPacket?,
  portraits: Map<String, String>,
  private val listener: Listener,
) {
  interface Listener {
    /** Toque corto o doble toque de TalkBack. */
    fun tap()
    /** hold_start, hold_end o hold_cancel, cada uno una sola vez por toque. */
    fun hold(action: String)
    /** Bajó el dedo: desde aquí se mide un posible arrastre. */
    fun pressed()
    /** Arrastre antes de armar: total en px desde [pressed]. */
    fun dragged(dx: Int, dy: Int)
    /** Soltó el dedo (o Android retiró el toque: [cancelled]); termina un arrastre. */
    fun released(cancelled: Boolean) {}
    fun options()
    fun move(across: Boolean)
    /** Ya se quitó la cabeza y no hay captura; llega una sola vez. */
    fun unavailable()
  }

  companion object {
    const val PROBLEM = "Hubo un problema"
  }

  private val density = ui.resources.displayMetrics.density
  private val head = head3d?.let { packet -> Head3dView(ui, ::fail).apply { setHead(packet) } }
  // Con cabeza 3D no se lee ni un retrato: nunca hay una segunda cara.
  private val faces = if (head == null) decodeAll(portraits) else emptyMap()
  private val content: View = head ?: ImageView(ui).apply {
    scaleType = ImageView.ScaleType.FIT_CENTER
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val portrait = content as? ImageView
  private val ring = GradientDrawable().apply {
    cornerRadius = dp(19).toFloat()
    setColor(PAPER)
  }
  private val arm: Runnable = Runnable { touch.timer(SystemClock.uptimeMillis()) }
  private val touch: CompanionFaceTouch = CompanionFaceTouch({ main.postDelayed(arm, it) }, { main.removeCallbacks(arm) }, ::onGesture)

  private var phase = ""
  private var caption = ""
  private var failed = false
  private var onRight = true
  private var lower = false

  /** Para TalkBack: qué hace ahora la acción de opciones. */
  var optionsOpen = true

  /** Hay algo que mostrar: la cabeza 3D o los cuatro retratos. Si no, la ventana no se abre. */
  val ready = head != null || faces.size == POSES.size

  val view = FrameLayout(ui).apply {
    background = ring
    foreground = RippleDrawable(ColorStateList.valueOf(PRESS), null, GradientDrawable().apply {
      cornerRadius = dp(19).toFloat()
      setColor(PAPER)
    })
    elevation = dp(4).toFloat()
    // La cabeza se recorta con la tarjeta, como el retrato.
    clipToOutline = true
    isClickable = true
    isFocusable = true
    setOnClickListener { listener.tap() }
    setOnTouchListener(::onTouch)
    accessibilityDelegate = Role()
    addView(content, FrameLayout.LayoutParams(dp(54), dp(54), Gravity.CENTER))
  }

  /** `restart` del renderer solo cuando llega otra frase mientras habla. */
  fun show(next: String, text: String, animate: Boolean) {
    if (failed) return
    val restart = next == "talking" && phase == "talking" && text != caption
    caption = text
    head?.setPhase(next, restart)
    if (next == phase) return
    phase = next
    val look = LOOKS[next] ?: LOOKS.getValue("idle")
    ring.setStroke(dp(3), look.ring)
    view.contentDescription = "Tu personaje: ${look.word}"
    portrait?.run {
      setImageDrawable(faces[look.portrait])
      if (animate) {
        // Cambio de gesto suave, sin saltos (Android lo quita si se reducen las animaciones).
        alpha = 0.5f
        animate().alpha(1f).setDuration(180).start()
      }
    }
  }

  /** Dónde quedó la cara: la cabeza mira hacia el centro y TalkBack ofrece moverla al otro lado. */
  fun place(right: Boolean, low: Boolean) {
    onRight = right
    lower = low
    head?.setFacing(if (right) -1 else 1)
  }

  /** true = aceptada (aún no dibujada). false en la ruta de retratos o si la cabeza falló. */
  fun setHead(next: HeadPacket): Boolean {
    val live = head ?: return false
    if (failed) return false
    live.setHead(next)
    return true
  }

  /** Ocultar la ventana a mitad de un mantener lo cancela (hold_cancel). */
  fun cancelHold() = touch.cancel()

  /** Al cerrar la ventana: corta el toque y suelta la cabeza o los retratos. */
  fun release() {
    touch.disable()
    head?.release()
    portrait?.setImageDrawable(null)
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun onTouch(v: View, e: MotionEvent): Boolean {
    val x = e.rawX / density
    val y = e.rawY / density
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        touch.down(x, y, e.eventTime, cancelDownAt(v, e.rawY))
        if (touch.enabled) {
          listener.pressed()
          v.drawableHotspotChanged(e.x, e.y)
        }
      }
      MotionEvent.ACTION_MOVE -> touch.move(x, y, e.eventTime)
      MotionEvent.ACTION_UP -> { touch.up(e.eventTime); listener.released(cancelled = false) }
      // Un segundo dedo o Android que retira el toque: nunca termina como hablar ni detiene.
      MotionEvent.ACTION_POINTER_DOWN, MotionEvent.ACTION_CANCEL -> { touch.cancel(); listener.released(cancelled = true) }
    }
    v.isPressed = touch.pressing
    return true
  }

  private fun onGesture(effect: CompanionGestureEffect) {
    when (effect.action) {
      CompanionGestureAction.BEGIN -> {
        view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        listener.hold("hold_start")
      }
      CompanionGestureAction.END -> listener.hold("hold_end")
      CompanionGestureAction.CANCEL -> listener.hold("hold_cancel")
      CompanionGestureAction.TOGGLE -> view.performClick()
      CompanionGestureAction.DRAG -> listener.dragged(px(touch.dragX), px(touch.dragY))
    }
  }

  /** Una sola vez y nunca después de release (lo asegura Head3dView). Sin reintento ni otra cara. */
  private fun fail(code: String) {
    if (failed) return
    failed = true
    Log.w(TAG, "Cabeza 3D no disponible: $code")
    // Primero se corta un mantener en curso (hold_cancel), luego se avisa.
    touch.disable()
    head?.let {
      it.release()
      view.removeView(it)
    }
    view.isPressed = false
    view.isClickable = false
    ring.setColor(ERROR_SOFT)
    ring.setStroke(dp(3), ERROR)
    view.contentDescription = "No puedo mostrar a tu personaje"
    view.addView(TextView(ui).apply {
      text = "!"
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 28f)
      setTextColor(ERROR)
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }, FrameLayout.LayoutParams(-1, -1))
    listener.unavailable()
  }

  /** TalkBack: botón que dice qué hace tocarlo, más opciones, mover y cancelar (no se puede arrastrar ni mantener). */
  private inner class Role : View.AccessibilityDelegate() {
    override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
      super.onInitializeAccessibilityNodeInfo(host, info)
      if (failed) return
      info.className = Button::class.java.name
      LOOKS[phase]?.let { info.addAction(AccessibilityAction(AccessibilityNodeInfo.ACTION_CLICK, it.tap)) }
      info.addAction(AccessibilityAction(SHOW_OPTIONS, if (optionsOpen) "Ocultar opciones" else "Mostrar Detener y MundoAzul"))
      info.addAction(AccessibilityAction(MOVE_ACROSS, if (onRight) "Mover a la izquierda" else "Mover a la derecha"))
      info.addAction(AccessibilityAction(MOVE_UPDOWN, if (lower) "Mover arriba" else "Mover abajo"))
      if (phase == "listening" || phase == "thinking" || phase == "talking") info.addAction(AccessibilityAction(CANCEL_TALK, "Cancelar"))
    }

    override fun performAccessibilityAction(host: View, action: Int, args: Bundle?): Boolean {
      if (failed) return super.performAccessibilityAction(host, action, args)
      when (action) {
        SHOW_OPTIONS -> listener.options()
        MOVE_ACROSS -> listener.move(across = true)
        MOVE_UPDOWN -> listener.move(across = false)
        CANCEL_TALK -> listener.hold("hold_cancel")
        else -> return super.performAccessibilityAction(host, action, args)
      }
      return true
    }
  }

  /** Desde este toque, ¿el deslizar de cancelar cabe hacia arriba sin entrar en las barras del sistema? Si no, hacia abajo. */
  private fun cancelDownAt(v: View, rawY: Float): Boolean {
    val insets = v.rootWindowInsets
    val (top, bottom) = when {
      insets == null -> 0 to 0
      Build.VERSION.SDK_INT >= 30 -> insets.getInsets(WindowInsets.Type.systemBars()).let { it.top to it.bottom }
      else -> @Suppress("DEPRECATION") (insets.systemWindowInsetTop to insets.systemWindowInsetBottom)
    }
    val screen = ui.resources.displayMetrics.heightPixels
    return CompanionFaceTouch.cancelDown((rawY - top) / density, (screen - bottom - rawY) / density)
  }

  private fun dp(value: Int) = (value * density + 0.5f).toInt()

  private fun px(dp: Float) = (dp * density).roundToInt()

  private fun decodeAll(portraits: Map<String, String>): Map<String, Drawable> {
    val decoded = HashMap<String, Drawable>()
    for (pose in POSES) {
      val face = portraits[pose]?.let(::decode)
      if (face == null) Log.w(TAG, "Retrato no válido: $pose") else decoded[pose] = face
    }
    return decoded
  }

  /** PNG cuadrado chico o nada: nunca decodifica algo grande ni que no sea PNG. */
  private fun decode(data: String): Drawable? {
    if (data.isEmpty() || data.length > MAX_BASE64) return null
    val bytes = try {
      Base64.decode(data, Base64.DEFAULT)
    } catch (_: IllegalArgumentException) {
      return null
    }
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, size)
    if (size.outMimeType != "image/png" || size.outWidth !in 1..MAX_SIDE || size.outHeight !in 1..MAX_SIDE) return null
    val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
    return BitmapDrawable(ui.resources, bitmap)
  }
}
