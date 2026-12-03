package expo.modules.mundocompanion

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PixelFormat
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowManager
import expo.modules.mundocompanion.CompanionPalette.ERROR
import expo.modules.mundocompanion.CompanionPalette.PAPER
import kotlin.math.hypot

/** Cuándo la cara está sobre la X: su centro dentro del círculo, con un margen para dedos que tiemblan. */
internal object CompanionDrop {
  fun over(faceX: Int, faceY: Int, targetX: Int, targetY: Int, radiusPx: Int): Boolean =
    radiusPx > 0 && hypot((faceX - targetX).toDouble(), (faceY - targetY).toDouble()) <= radiusPx * 1.6
}

// Medidas en dp: el círculo de la X y su distancia al borde de abajo.
private const val CIRCLE = 56
private const val FROM_BOTTOM = 72

/**
 * La X para soltar a tu personaje y detenerlo, como las burbujas de chat: aparece abajo al centro solo
 * mientras se arrastra la cara y crece cuando la cara está encima. No recibe toques (siguen en la cara);
 * TalkBack usa Detener en Opciones. Solo desde el hilo principal.
 */
internal class CompanionDropTarget(ui: Context, private val windows: WindowManager) {
  private val density = ui.resources.displayMetrics.density
  private val view = Cross(ui, dp(CIRCLE)).apply {
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    isClickable = false
    isFocusable = false
  }
  private val params = WindowManager.LayoutParams(dp(CIRCLE) * 2, dp(CIRCLE) * 2, OVERLAY_TYPE,
    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
    PixelFormat.TRANSLUCENT).apply {
    gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
    y = dp(FROM_BOTTOM) - dp(CIRCLE) / 2
    title = "MundoAzul soltar para detener"
  }
  private var shown = false

  /** La cara está encima: soltarla ahora detiene a tu personaje. */
  var hot = false
    private set

  fun show() {
    if (shown) return
    hot = false
    view.hot = false
    shown = runCatching { windows.addView(view, params) }.isSuccess
    if (shown) {
      view.alpha = 0f
      view.animate().alpha(1f).setDuration(150).start()
    }
  }

  fun hide() {
    hot = false
    if (!shown) return
    shown = false
    view.animate().cancel()
    runCatching { windows.removeView(view) }
  }

  /** Centro de la cara en px de pantalla: marca la X (y vibra al entrar) si está encima. */
  fun follow(faceX: Int, faceY: Int) {
    if (!shown || !view.isLaidOut) return
    val at = IntArray(2).also { view.getLocationOnScreen(it) }
    val next = CompanionDrop.over(faceX, faceY, at[0] + view.width / 2, at[1] + view.height / 2, dp(CIRCLE) / 2)
    if (next == hot) return
    hot = next
    view.hot = next
    if (next) view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
  }

  /** Dónde está mientras se ve, para taparla en una captura de pantalla pedida. */
  fun screenArea(): ScreenRect? {
    if (!shown || !view.isLaidOut || view.width <= 0) return null
    val at = IntArray(2).also { view.getLocationOnScreen(it) }
    return ScreenRect(at[0], at[1], at[0] + view.width, at[1] + view.height)
  }

  private fun dp(value: Int) = (value * density + 0.5f).toInt()
}

/** Círculo rojo con borde blanco y una X blanca: se lee sobre apps claras y oscuras. */
private class Cross(context: Context, private val circle: Int) : View(context) {
  var hot = false
    set(value) {
      field = value
      animate().scaleX(if (value) 1.25f else 1f).scaleY(if (value) 1.25f else 1f).setDuration(120).start()
    }
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ERROR; style = Paint.Style.FILL }
  private val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = PAPER; style = Paint.Style.STROKE; strokeWidth = circle * 0.06f }
  private val mark = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = PAPER; style = Paint.Style.STROKE; strokeWidth = circle * 0.09f; strokeCap = Paint.Cap.ROUND
  }

  override fun onDraw(canvas: Canvas) {
    val cx = width / 2f
    val cy = height / 2f
    val radius = circle / 2f
    canvas.drawCircle(cx, cy, radius, fill)
    canvas.drawCircle(cx, cy, radius - edge.strokeWidth / 2, edge)
    val arm = radius * 0.38f
    canvas.drawLine(cx - arm, cy - arm, cx + arm, cy + arm, mark)
    canvas.drawLine(cx - arm, cy + arm, cx + arm, cy - arm, mark)
  }
}
