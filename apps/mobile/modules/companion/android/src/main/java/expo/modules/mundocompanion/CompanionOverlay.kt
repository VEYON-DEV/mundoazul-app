package expo.modules.mundocompanion

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.Configuration
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.Display
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import expo.modules.mundocompanion.render3d.HeadPacket
import kotlin.math.hypot
import kotlin.math.max

/** Lo que JS pide mostrar en la ventana: gesto, frase corta y si se ve. */
data class CompanionPresentation(val phase: String, val caption: String, val visible: Boolean)

private const val TAG = "CompanionOverlay"

/** El mismo toque repetido enseguida (dedos que tiemblan) no deshace el primero. Mantener no pasa por aquí. */
private const val TAP_GAP_MS = 400L

// Medidas en dp: la cara, Opciones, el aire para la sombra y la separación con el globo.
private const val FACE = 64
private const val OPTIONS = 48
private const val PAD = 8
private const val GAP = 8

private val PHASES = setOf("idle", "listening", "thinking", "talking", "error")

internal val OVERLAY_TYPE =
  if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
  else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE

/**
 * Tu personaje flotando sobre otras apps: su cabeza 3D viva (o, en la ruta
 * anterior, su retrato) con el botón Opciones hacia el centro de la pantalla.
 * Mientras escucha, piensa o habla muestra al lado un globo con la frase
 * corta; Opciones abre Detener y MundoAzul (también al aparecer, para
 * enseñarlos). Arrastrarla hasta la X de abajo también la detiene.
 * Mantener, tocar y arrastrar la cara lo resuelve CompanionFace;
 * el globo, CompanionBubble. Aquí vive la ventana: dónde está, cuándo se ve y
 * qué acciones salen. No toma el teclado ni los toques de fuera. Qué hace cada
 * acción lo decide el servicio (onAction). Solo desde el hilo principal.
 */
class CompanionOverlay(
  context: Context,
  portraits: Map<String, String>,
  private val onAction: (String) -> Unit,
  head3d: HeadPacket? = null,
) {
  private val ui = windowContext(context)
  private val windows = ui.getSystemService(WindowManager::class.java)
  private val density = ui.resources.displayMetrics.density
  private val main = Handler(Looper.getMainLooper())

  private var shown = false
  private var disposed = false
  /** La cabeza no se pudo dibujar: sin cara ni captura, con Detener y MundoAzul siempre a mano. */
  private var failed = false
  private var phase = ""
  private var caption = ""
  private var open = true
  private var lastTap = 0L
  private var lastAction = ""
  private var bounds = area()

  // Dónde está la cara (px); la ventana se acomoda alrededor. Empieza a la derecha, un poco arriba del medio.
  private var faceX = bounds.first
  private var faceY = (bounds.second * 0.4f).toInt()
  private var startX = 0
  private var startY = 0
  /** Se está arrastrando la cara o el globo: se ve la X para soltarla y detenerla. */
  private var dragging = false
  private val drop = CompanionDropTarget(ui, windows)

  private val params = WindowManager.LayoutParams(
    WindowManager.LayoutParams.WRAP_CONTENT,
    WindowManager.LayoutParams.WRAP_CONTENT,
    OVERLAY_TYPE,
    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
      WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or
      WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
    PixelFormat.TRANSLUCENT,
  ).apply {
    gravity = Gravity.TOP or Gravity.START
    title = "MundoAzul"
  }

  private val face = CompanionFace(ui, main, head3d, portraits, object : CompanionFace.Listener {
    override fun tap() = act("listen")
    override fun hold(action: String) {
      if (action == "hold_start" && open) toggle()
      send(action)
    }
    override fun pressed() = grab()
    override fun dragged(dx: Int, dy: Int) = drag(dx, dy)
    override fun released(cancelled: Boolean) = release(cancelled)
    override fun options() = toggle()
    override fun move(across: Boolean) = shift(across)
    override fun unavailable() = headUnavailable()
  })
  private val bubble = CompanionBubble(ui, ::act, ::toggle)
  /** La cara y Opciones, centrados entre sí; Opciones siempre del lado del centro. */
  private val dock = LinearLayout(ui).apply {
    gravity = Gravity.CENTER_VERTICAL
    addView(face.view, LinearLayout.LayoutParams(dp(FACE), dp(FACE)))
    addView(bubble.options, LinearLayout.LayoutParams(dp(OPTIONS), dp(OPTIONS)))
  }
  private val strip = LinearLayout(ui)
  private val root = object : FrameLayout(ui) {
    override fun onConfigurationChanged(newConfig: Configuration) {
      super.onConfigurationChanged(newConfig)
      post {
        if (disposed) return@post
        bounds = area()
        arrange()
      }
    }
  }

  /** El globo también se arrastra (sin mantener ni tocar); la cara lo hace con su propio gesto. */
  @SuppressLint("ClickableViewAccessibility")
  private val slide = object : View.OnTouchListener {
    private val slop = ViewConfiguration.get(ui).scaledTouchSlop
    private var fromX = 0f
    private var fromY = 0f
    private var moving = false

    override fun onTouch(v: View, e: MotionEvent): Boolean {
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          grab()
          fromX = e.rawX
          fromY = e.rawY
          moving = false
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = e.rawX - fromX
          val dy = e.rawY - fromY
          if (!moving && hypot(dx, dy) > slop) moving = true
          if (moving) drag(dx.toInt(), dy.toInt())
        }
        MotionEvent.ACTION_UP -> release(cancelled = false)
        MotionEvent.ACTION_CANCEL -> release(cancelled = true)
      }
      return true
    }
  }

  /** Un toque en otra app cierra las opciones (Android no dice dónde fue). */
  @SuppressLint("ClickableViewAccessibility")
  private val outside = View.OnTouchListener { _, e ->
    if (e.actionMasked == MotionEvent.ACTION_OUTSIDE && open) toggle()
    false
  }

  init {
    strip.addView(bubble.panel)
    strip.addView(dock)
    root.setPadding(dp(PAD), dp(PAD), dp(PAD), dp(PAD))
    root.addView(strip)
    root.setOnTouchListener(outside)
    bubble.panel.setOnTouchListener(slide)
  }

  /** Muestra, cambia o quita la ventana. false si no hay cara o Android no la deja mostrar (el servicio termina). */
  fun update(presentation: CompanionPresentation): Boolean {
    if (disposed || !face.ready || Looper.myLooper() != Looper.getMainLooper()) return false
    if (!presentation.visible) {
      hide()
      return true
    }
    if (!Settings.canDrawOverlays(ui)) {
      hide()
      return false
    }
    present(presentation)
    // Permiso quitado, ventana inválida o pantalla que ya no existe: el servicio decide.
    if (!shown) shown = quietly("mostrar la ventana") { windows.addView(root, params) }
    return shown
  }

  /**
   * Otra cabeza para la misma ventana. true = aceptada, no que ya se dibujó;
   * false si la ventana se cerró, es la ruta de retratos o la cabeza falló.
   */
  fun setHead(next: HeadPacket): Boolean =
    !disposed && Looper.myLooper() == Looper.getMainLooper() && face.setHead(next)

  /** Dónde se ven la cara, Opciones, el globo y la X (px de pantalla), para taparlos en una captura pedida. */
  internal fun screenAreas(): List<ScreenRect> {
    if (disposed || !shown || !strip.isLaidOut || strip.width <= 0) return listOfNotNull(drop.screenArea())
    val at = IntArray(2).also { strip.getLocationOnScreen(it) }
    return listOfNotNull(ScreenRect(at[0], at[1], at[0] + strip.width, at[1] + strip.height), drop.screenArea())
  }

  /** Quita la ventana y suelta la cabeza. Después no sale ninguna acción y update devuelve false. */
  fun dismiss() {
    if (disposed) return
    // Un mantener en curso se corta antes de soltar la cara; la captura la revoca el servicio al cerrar.
    hide()
    drop.hide()
    disposed = true
    main.removeCallbacksAndMessages(null)
    face.release()
  }

  private fun present(p: CompanionPresentation) {
    phase = if (p.phase in PHASES) p.phase else "idle"
    caption = p.caption.trim()
    face.show(phase, caption, animate = shown)
    refresh()
  }

  private fun refresh() {
    bubble.render(phase, caption, open, failed)
    face.optionsOpen = open
    arrange()
  }

  private fun toggle() {
    open = !open
    refresh()
  }

  private fun headUnavailable() {
    if (disposed || failed) return
    failed = true
    refresh()
    send("head_unavailable")
  }

  private fun grab() {
    bounds = area()
    startX = faceX
    startY = faceY
  }

  private fun drag(dx: Int, dy: Int) {
    faceX = startX + dx
    faceY = startY + dy
    arrange()
    if (!dragging) { dragging = true; drop.show() }
    val at = IntArray(2).also { face.view.getLocationOnScreen(it) }
    drop.follow(at[0] + face.view.width / 2, at[1] + face.view.height / 2)
  }

  /** Soltó el dedo: sobre la X detiene a tu personaje; en otro lugar solo queda ahí. */
  private fun release(cancelled: Boolean) {
    if (!dragging) return
    dragging = false
    val stop = drop.hot && !cancelled
    drop.hide()
    if (stop) send("stop")
  }

  /** Para TalkBack: al otro lado, o entre arriba y abajo. */
  private fun shift(across: Boolean) {
    bounds = area()
    val side = dp(FACE)
    if (across) faceX = bounds.first - faceX - side
    else faceY = (bounds.second * if (faceY + side / 2 > bounds.second / 2) 0.15f else 0.7f).toInt()
    arrange()
  }

  /** Acomoda la ventana alrededor de la cara: Opciones y el globo van hacia el centro de la pantalla. */
  private fun arrange() {
    val side = dp(FACE)
    val pad = dp(PAD)
    faceX = faceX.coerceIn(pad, max(pad, bounds.first - pad - side))
    faceY = faceY.coerceIn(pad, max(pad, bounds.second - pad - side))
    val left = faceX + side / 2 > bounds.first / 2
    val up = faceY + side / 2 > bounds.second / 2
    face.place(right = left, low = up)
    order(strip, bubble.panel, if (left) 0 else 1)
    order(dock, bubble.options, if (left) 0 else 1)
    (bubble.panel.layoutParams as LinearLayout.LayoutParams).apply {
      marginStart = if (left) 0 else dp(GAP)
      marginEnd = if (left) dp(GAP) else 0
    }
    strip.gravity = if (up) Gravity.BOTTOM else Gravity.TOP
    root.measure(
      View.MeasureSpec.makeMeasureSpec(bounds.first, View.MeasureSpec.AT_MOST),
      View.MeasureSpec.makeMeasureSpec(bounds.second, View.MeasureSpec.AT_MOST),
    )
    val before = if (left) widthIfShown(bubble.options) + widthIfShown(bubble.panel, dp(GAP)) else 0
    val x = (faceX - pad - before).coerceIn(0, max(0, bounds.first - root.measuredWidth))
    val y = (if (up) faceY + side + pad - root.measuredHeight else faceY - pad).coerceIn(0, max(0, bounds.second - root.measuredHeight))
    if (x == params.x && y == params.y) return
    params.x = x
    params.y = y
    if (shown) quietly("mover la ventana") { windows.updateViewLayout(root, params) }
  }

  private fun widthIfShown(view: View, margin: Int = 0) = if (view.visibility == View.VISIBLE) view.measuredWidth + margin else 0

  private fun order(parent: LinearLayout, child: View, index: Int) {
    if (parent.indexOfChild(child) == index) return
    parent.removeView(child)
    parent.addView(child, index)
  }

  /** Ocultar no es detener: corta un mantener en curso (hold_cancel) y la vista suelta su superficie al salir. */
  private fun hide() {
    face.cancelHold()
    dragging = false
    drop.hide()
    if (!shown) return
    shown = false
    quietly("quitar la ventana") { windows.removeView(root) }
  }

  /** Parte de la pantalla donde cabe la ventana (sin las barras del sistema). */
  private fun area(): Pair<Int, Int> {
    if (Build.VERSION.SDK_INT >= 30) {
      val metrics = windows.currentWindowMetrics
      val bars = metrics.windowInsets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
      return Pair(metrics.bounds.width() - bars.left - bars.right, metrics.bounds.height() - bars.top - bars.bottom)
    }
    val screen = ui.resources.displayMetrics
    return Pair(screen.widthPixels, screen.heightPixels)
  }

  /** Toques en botones y la cara: un mismo toque repetido enseguida cuenta una vez; cierra las opciones. */
  private fun act(action: String) {
    val now = SystemClock.uptimeMillis()
    if (disposed || (action == lastAction && now - lastTap < TAP_GAP_MS)) return
    lastTap = now
    lastAction = action
    if (open) toggle()
    send(action)
  }

  /** Las acciones salen después del toque, nunca en medio de él: el servicio puede cerrar la ventana. */
  private fun send(action: String) {
    if (!disposed) main.post { if (!disposed) quietly("hacer «$action»") { onAction(action) } }
  }

  private fun dp(value: Int) = (value * density + 0.5f).toInt()
}

/** Una falla de Android con la ventana nunca cierra la app: deja un aviso fijo (sin datos) y devuelve false. */
private inline fun quietly(what: String, block: () -> Unit): Boolean = try {
  block()
  true
} catch (_: RuntimeException) {
  Log.w(TAG, "No se pudo $what")
  false
}

/** En Android 11+ la ventana usa su propio contexto de pantalla (medidas y giros correctos desde un servicio). */
private fun windowContext(context: Context): Context {
  if (Build.VERSION.SDK_INT < 30) return context
  return try {
    val display = context.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY) ?: return context
    context.createDisplayContext(display).createWindowContext(OVERLAY_TYPE, null)
  } catch (_: RuntimeException) {
    Log.w(TAG, "Sin contexto de ventana; uso el del servicio")
    context
  }
}
