package expo.modules.mundocompanion

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
import android.view.WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
import android.view.WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
import android.view.WindowManager.LayoutParams.MATCH_PARENT
import android.view.WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY

/** Physical screen rect → padded rect in the overlay view's own coordinates, clipped to it; null if none of it shows. */
internal object HintProjection {
  fun project(rect: ScreenRect, originX: Int, originY: Int, width: Int, height: Int, pad: Int): ScreenRect? {
    if (!rect.valid || width <= 0 || height <= 0) return null
    val local = rect.local(originX, originY)
    if (local.right <= 0 || local.bottom <= 0 || local.left >= width || local.top >= height) return null
    return ScreenRect(maxOf(0, local.left - pad), maxOf(0, local.top - pad), minOf(width, local.right + pad), minOf(height, local.bottom + pad))
  }
}

/**
 * Default hint surface: one transparent TYPE_ACCESSIBILITY_OVERLAY window owned by our own
 * AccessibilityService, FLAG_NOT_TOUCHABLE and FLAG_NOT_FOCUSABLE, so every touch and the
 * keyboard stay with the app below (Android treats this overlay as trusted). It draws a single
 * framed rectangle around the validated control: no dimmer, screenshot, gesture or node read.
 * The rect arrives in physical screen pixels and is projected with the view's real
 * getLocationOnScreen origin, both when accepting it and on every draw. Main thread only.
 */
internal class AccessibilityHintSurface(service: AccessibilityService) : ScreenHintSurface {
  private val windows = service.getSystemService(WindowManager::class.java)
  private val density = service.resources.displayMetrics.density
  private val pad = dp(6f).toInt()
  private val view = HintView(service, pad, dp(14f), dp(7f), dp(4f))
  private val main = Handler(Looper.getMainLooper())
  // Safety net only: the observation service clears on its own expiry, window or app change, and hides a ring whose target left.
  private val expire = Runnable { view.target = null; view.invalidate() }
  private var added = false
  private var closed = false

  private val params = WindowManager.LayoutParams(MATCH_PARENT, MATCH_PARENT, TYPE_ACCESSIBILITY_OVERLAY,
    FLAG_NOT_TOUCHABLE or FLAG_NOT_FOCUSABLE or FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT).apply {
    gravity = Gravity.TOP or Gravity.START
    title = "MundoAzul guía"
    if (Build.VERSION.SDK_INT >= 30) {
      layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      fitInsetsTypes = 0
    } else if (Build.VERSION.SDK_INT >= 28) {
      layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
  }

  override fun prepare() {
    if (closed || added) return
    added = try { windows.addView(view, params); true } catch (_: Exception) { false }
  }

  override fun show(rect: ScreenRect): Boolean {
    if (closed) return false
    // Just added (or never prepared): not laid out yet, so nothing is claimed as visible.
    if (!added) { prepare(); return false }
    if (!view.isAttachedToWindow || !view.isLaidOut || view.width <= 0 || view.height <= 0) return false
    val origin = IntArray(2).also { view.getLocationOnScreen(it) }
    if (HintProjection.project(rect, origin[0], origin[1], view.width, view.height, pad) == null) return false
    view.target = rect
    view.invalidate()
    main.removeCallbacks(expire)
    main.postDelayed(expire, 15000)
    return true
  }

  override fun hide() {
    main.removeCallbacks(expire)
    view.target = null
    view.invalidate()
  }

  override fun clear() {
    main.removeCallbacks(expire)
    view.target = null
    if (added) { runCatching { windows.removeViewImmediate(view) }; added = false }
  }

  override fun close() { clear(); closed = true }

  private fun dp(value: Float) = value * density
}

/** Draws the frame: a dark halo under a gold ring, so it reads over light and dark apps. */
private class HintView(context: Context, private val pad: Int, private val corner: Float, halo: Float, ring: Float) : View(context) {
  var target: ScreenRect? = null
  private val origin = IntArray(2)
  private val box = RectF()
  private val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = halo; color = CompanionPalette.AZUL_HONDO }
  private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = ring; color = CompanionPalette.SOL }

  init {
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    isClickable = false
    isFocusable = false
  }

  override fun onDraw(canvas: Canvas) {
    val rect = target ?: return
    getLocationOnScreen(origin)
    val local = HintProjection.project(rect, origin[0], origin[1], width, height, pad) ?: return
    val inset = haloPaint.strokeWidth / 2
    box.set(local.left + inset, local.top + inset, local.right - inset, local.bottom - inset)
    if (box.width() <= 0f || box.height() <= 0f) return
    canvas.drawRoundRect(box, corner, corner, haloPaint)
    canvas.drawRoundRect(box, corner, corner, ringPaint)
  }
}
