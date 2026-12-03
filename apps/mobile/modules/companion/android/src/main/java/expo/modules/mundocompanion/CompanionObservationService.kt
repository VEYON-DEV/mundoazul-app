package expo.modules.mundocompanion

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.annotation.TargetApi
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Point
import android.graphics.Rect
import android.os.Build
import android.os.SystemClock
import android.view.Display
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityWindowInfo
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Optional, explicitly enabled screen source. Only observe() (WhatsApp nodes, legacy) and observeImage() (one
 * requested screenshot of any app, API 30+) read the screen. No streaming, no periodic capture. A screenshot stays
 * usable while its app window stays: scrolls, turning banners or video only re-check the pointed target.
 */
class CompanionObservationService : AccessibilityService() {
  companion object {
    @Volatile internal var active: CompanionObservationService? = null
    private const val MIN_CAPTURE_GAP_MS = 1000L
    /** A previous hint ring leaves the compositor before the shot. Our face stays on screen: it is covered in the image. */
    private const val SETTLE_MS = 100L
  }
  /** A ring on screen and the small controls that identify what it marks (see [ScreenImagePlan.target]). */
  private data class Pointed(val rect: ScreenRect, val target: Set<NodePrint>)
  private val authority = ObservationAuthority()
  private val lock = Any()
  private var nodes = emptyList<ObservedNode>()
  private var surface: ScreenHintSurface? = null
  private var pointedAlias: String? = null
  // Pixel frames: prints of the captured window and the pointed target, guarded by lock. RAM only.
  private var prints = emptyList<NodePrint>()
  private var pointed: Pointed? = null
  private val checks = Executors.newSingleThreadExecutor { task -> Thread(task, "MundoAzulScreenChecks").apply { isDaemon = true } }
  private val captures = Executors.newSingleThreadExecutor { task -> Thread(task, "MundoAzulScreenImage").apply { isDaemon = true } }
  private val shots = Executors.newSingleThreadExecutor { task -> Thread(task, "MundoAzulScreenShot").apply { isDaemon = true } }
  private val checking = AtomicBoolean(false)
  private val capturing = AtomicBoolean(false)
  private val pixelChecking = AtomicBoolean(false)
  private val pixelDirty = AtomicBoolean(false)
  @Volatile private var lastCaptureAt = 0L
  /** How the last requested screenshot ended (null: it worked or none yet). Status only; never the screen's content. */
  @Volatile private var lastFailure: String? = null
  private val main get() = CompanionBridge.main
  private val expire = Runnable { clear("expired") }
  private val magnification = MagnificationController.OnMagnificationChangedListener { _, _, _, _, _ -> clear("magnification") }

  override fun onServiceConnected() {
    super.onServiceConnected()
    active?.takeIf { it !== this }?.clear("replaced")
    active = this
    serviceInfo = serviceInfo.apply { eventTypes = 0 }
    magnificationController.addListener(magnification, main)
    // Screen guidance is on by default in a running companion once Android allows it: tell JS right away.
    CompanionBridge.service?.let { CompanionBridge.publish(CompanionBridge.status(it)) }
  }
  private fun permitted(id: String) = active === this && CompanionBridge.service?.let {
    it.sessionId == id && it.screenAccess && !it.isHidden && it.mayCapture(id, it.captureEpoch)
  } == true
  /** Why [permitted] refused, in words the companion can act on: Android access, turned off here, or this turn ended. */
  private fun refusal(): String = when {
    active !== this -> "accessibility_off"
    CompanionBridge.service?.screenTurnedOff == true -> "screen_off"
    else -> "permission_required"
  }
  /** Why a screenshot cannot be taken on this phone at all; null when it can. */
  private fun unsupported(): String? = when {
    Build.VERSION.SDK_INT < 30 -> "unsupported_android"
    !screenshotsGranted() -> "screenshot_not_allowed"
    else -> null
  }
  /** For the status: a permanent reason first, else how the last request ended. Never «on» when it cannot look. */
  internal fun issue(): String? = unsupported() ?: lastFailure
  /** La app que la persona tiene delante; ver [ObservedWindowPolicy]. */
  private fun selection(): AccessibilityWindowInfo? = ObservedWindowPolicy.pick(
    windows.filter {
      it.type == AccessibilityWindowInfo.TYPE_APPLICATION && (Build.VERSION.SDK_INT < 30 || it.displayId == Display.DEFAULT_DISPLAY)
    },
    current = { it.isActive || it.isFocused }, layer = { it.layer }, ours = ::ours,
  )
  private fun ours(window: AccessibilityWindowInfo): Boolean {
    val root = window.root ?: return true
    return try { root.packageName?.toString() == packageName } finally { @Suppress("DEPRECATION") root.recycle() }
  }
  private fun bounds(window: AccessibilityWindowInfo): ScreenRect {
    val value = Rect(); window.getBoundsInScreen(value)
    return ScreenRect(value.left, value.top, value.right, value.bottom)
  }
  @Suppress("DEPRECATION")
  private fun geometry(): ScreenGeometry {
    val manager = getSystemService(WindowManager::class.java)
    val display = manager.defaultDisplay
    val bars = ArrayList<ScreenRect>()
    val cuts = ArrayList<ScreenRect>()
    val width: Int; val height: Int
    if (Build.VERSION.SDK_INT >= 30) {
      val metrics = manager.maximumWindowMetrics
      width = metrics.bounds.width(); height = metrics.bounds.height()
      val inset = metrics.windowInsets.getInsets(WindowInsets.Type.systemBars())
      if (inset.top > 0) bars.add(ScreenRect(0, 0, width, inset.top))
      if (inset.bottom > 0) bars.add(ScreenRect(0, height - inset.bottom, width, height))
      if (inset.left > 0) bars.add(ScreenRect(0, 0, inset.left, height))
      if (inset.right > 0) bars.add(ScreenRect(width - inset.right, 0, width, height))
      metrics.windowInsets.displayCutout?.boundingRects?.forEach { cuts.add(ScreenRect(it.left, it.top, it.right, it.bottom)) }
    } else { val point = Point(); display.getRealSize(point); width = point.x; height = point.y }
    val keyboard = windows.firstOrNull { it.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD }?.let { bounds(it) }
    return ScreenGeometry(width, height, display.rotation, resources.configuration.densityDpi, bars, keyboard, cuts)
  }
  private fun magnified(): Boolean = if (Build.VERSION.SDK_INT >= 33) {
    (magnificationController.magnificationConfig?.scale ?: 1f) != 1f
  } else magnificationController.scale != 1f

  /** Called on a worker queue; nothing is written to files, logs or SQL. */
  internal fun observe(session: String): Map<String, Any?> {
    if (!permitted(session)) return unavailable("permission_required")
    if (magnified()) return unavailable("magnification")
    clear("reobserved")
    val revision = authority.revision()
    val window = selection() ?: return unavailable("no_window")
    val root = window.root ?: return unavailable("no_nodes")
    val app = root.packageName?.toString().orEmpty()
    if (!ScreenControlPolicy.supported(app)) { @Suppress("DEPRECATION") root.recycle(); return unavailable("unsupported_app") }
    val geometry = geometry()
    val bounds = bounds(window)
    val observed = observationNodes(root, bounds)
    if (observed.isEmpty()) return unavailable("no_nodes")
    val stillAllowed = permitted(session) && !magnified()
    synchronized(lock) {
      val now = SystemClock.elapsedRealtime()
      val frame = if (stillAllowed) authority.publish(UUID.randomUUID().toString(), revision, app, window.id, bounds, geometry, now) else null
      if (frame == null) { recycle(observed); return unavailable("changed") }
      nodes = observed
      main.post {
        if (authority.active()?.id == frame.id) {
          if (surface == null) surface = ScreenHintSurfaceFactory.create?.invoke(this)
          surface?.prepare()
          serviceInfo = serviceInfo.apply { eventTypes = AccessibilityEvent.TYPE_WINDOWS_CHANGED or AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or
            AccessibilityEvent.TYPE_VIEW_SCROLLED or AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED }
          main.removeCallbacks(expire); main.postDelayed(expire, frame.validForMs)
        }
      }
      return mapOf("available" to true, "observation" to mapOf("id" to frame.id, "revision" to frame.revision,
        "packageName" to app, "windowId" to frame.windowId, "displayId" to 0, "window" to frame.window.map(),
        "geometry" to geometry.map(), "capturedAt" to isoNow(), "validForMs" to frame.validForMs.toInt(),
        "nodes" to observed.map { it.map() }))
    }
  }
  private fun isoNow() = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).apply {
    timeZone = java.util.TimeZone.getTimeZone("UTC")
  }.format(java.util.Date())

  private data class Source(val id: Int, val app: String, val bounds: ScreenRect)
  private fun source(): Source? {
    val window = selection() ?: return null
    val root = window.root ?: return null
    val app = try { root.packageName?.toString().orEmpty() } finally { @Suppress("DEPRECATION") root.recycle() }
    return if (app.isEmpty()) null else Source(window.id, app, bounds(window))
  }
  /** The app in front (its package), to confirm an app the companion opened is really there. Never exported raw. */
  internal fun frontApp(): String? = runCatching { source()?.app }.getOrNull()
  private fun screenshotsGranted() = ((serviceInfo?.capabilities ?: 0) and AccessibilityServiceInfo.CAPABILITY_CAN_TAKE_SCREENSHOT) != 0
  /** Readable app name for the person/model; never required, never the package id. */
  private fun appName(app: String): String? = runCatching {
    packageManager.getApplicationLabel(packageManager.getApplicationInfo(app, 0)).toString().trim()
  }.getOrNull()?.takeIf { it.isNotEmpty() && it.length <= 80 && it.none { c -> Character.isISOControl(c) || Character.getType(c) == Character.FORMAT.toInt() } }

  /**
   * One screenshot because the person asked for help: active session, screen access on, unlocked, capture owner.
   * Resolves [done] exactly once off the main thread. API < 30 has no accessibility screenshot: unavailable.
   */
  internal fun observeImage(session: String, done: (Map<String, Any?>) -> Unit) {
    if (Build.VERSION.SDK_INT < 30) { done(unavailable("unsupported_android")); return }
    if (!capturing.compareAndSet(false, true)) { done(unavailable("busy")); return }
    val finish = { result: Map<String, Any?> -> capturing.set(false); remember(result); done(result) }
    try {
      captures.execute { finish(try { captureImage(session) } catch (_: Exception) { unavailable("capture_failed") }) }
    } catch (_: Exception) { finish(unavailable("capture_failed")) }
  }

  @TargetApi(30)
  private fun captureImage(session: String): Map<String, Any?> {
    if (!permitted(session)) return unavailable(refusal())
    if (!screenshotsGranted()) return unavailable("screenshot_not_allowed")
    if (magnified()) return unavailable("magnification")
    val started = SystemClock.elapsedRealtime()
    val deadline = started + 4000
    if (started - lastCaptureAt < MIN_CAPTURE_GAP_MS) return unavailable("too_soon")
    clear("reobserved")
    val revision = authority.revision()
    val before = source() ?: return unavailable("no_window")
    val geometry = geometry()
    if (!geometry.valid || !before.bounds.inside(geometry.screen)) return unavailable("changed")
    // Password masks must describe the screenshot, not a later scroll or relayout.
    val pre = ScreenImageCapture.scan(windows, before.id, deadline)
    if (!pre.complete) return unavailable("screen_too_complex")
    if (SystemClock.elapsedRealtime() >= deadline) return unavailable("too_slow")
    lastCaptureAt = started
    // Our face and bubble stay visible (no flicker); where they are is covered in the image instead.
    val coveredBefore = ownWindows(session) ?: return unavailable("permission_required")
    Thread.sleep(SETTLE_MS)
    val shot = if (permitted(session)) screenshot(minOf(2000L, deadline - SystemClock.elapsedRealtime())) else null to "permission_required"
    val full = shot.first ?: return unavailable(shot.second ?: "capture_failed")
    var image: Bitmap? = null
    try {
      if (SystemClock.elapsedRealtime() >= deadline) return unavailable("too_slow")
      if (!ScreenImagePlan.matches(full.width, full.height, geometry)) return unavailable("changed")
      val after = source()
      if (after != before || geometry() != geometry || !permitted(session) || magnified()) return unavailable("changed")
      // FLAG_SECURE layers come back black: refuse instead of sending an invented black screen.
      val appArea = ScreenImagePlan.project(before.bounds, geometry.widthPx, geometry.heightPx, full.width, full.height, 0)
        ?: return unavailable("changed")
      if (ScreenImageCapture.blanked(full, appArea)) return unavailable("secure_window")
      val scan = ScreenImageCapture.scan(windows, before.id, deadline)
      if (!scan.complete) return unavailable("screen_too_complex")
      if (!ScreenImagePlan.masksHold(pre, scan)) return unavailable("changed")
      val covered = coveredBefore + (ownWindows(session) ?: return unavailable("permission_required"))
      val attempts = ScreenImagePlan.SHRINKS.mapNotNull { ScreenImagePlan.size(geometry.widthPx, geometry.heightPx, it) }.distinct()
      var size: Pair<Int, Int>? = null
      var bytes: ByteArray? = null
      for (attempt in attempts) {
        if (SystemClock.elapsedRealtime() >= deadline) return unavailable("too_slow")
        image?.recycle()
        val rendered = ScreenImageCapture.render(full, attempt.first, attempt.second).also { image = it }
        ScreenImageCapture.mask(rendered, (scan.passwords + covered).mapNotNull {
          ScreenImagePlan.project(it, geometry.widthPx, geometry.heightPx, attempt.first, attempt.second, ScreenImagePlan.MASK_PAD_PX)
        })
        val fit = ScreenImagePlan.firstWithin(ScreenImagePlan.QUALITIES) {
          if (SystemClock.elapsedRealtime() < deadline) ScreenImageCapture.jpeg(rendered, it) else null
        }
        if (fit != null) { size = attempt; bytes = fit.second; break }
      }
      val encoded = bytes ?: return unavailable("image_too_large")
      val (width, height) = size ?: return unavailable("image_too_large")
      val data = java.util.Base64.getEncoder().encodeToString(encoded)
      val name = appName(before.app)
      synchronized(lock) {
        if (SystemClock.elapsedRealtime() >= deadline) return unavailable("too_slow")
        val frame = if (permitted(session) && !magnified()) authority.publish(UUID.randomUUID().toString(), revision, before.app,
          before.id, before.bounds, geometry, SystemClock.elapsedRealtime(), pixels = true) else null
        if (frame == null) return unavailable("changed")
        prints = ScreenImagePlan.anchors(pre.prints, scan.prints)
        main.post {
          if (authority.active()?.id == frame.id) {
            if (surface == null) surface = ScreenHintSurfaceFactory.create?.invoke(this)
            surface?.prepare()
            serviceInfo = serviceInfo.apply { eventTypes = AccessibilityEvent.TYPE_WINDOWS_CHANGED or AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or
              AccessibilityEvent.TYPE_VIEW_SCROLLED or AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED }
            main.removeCallbacks(expire); main.postDelayed(expire, frame.validForMs)
          }
        }
        val observation = mutableMapOf<String, Any?>("id" to frame.id, "revision" to frame.revision,
          "packageName" to before.app, "windowId" to frame.windowId, "displayId" to 0, "window" to frame.window.map(),
          "geometry" to geometry.map(), "capturedAt" to isoNow(), "validForMs" to frame.validForMs.toInt(), "nodes" to emptyList<Any>(),
          "image" to mapOf("mediaType" to "image/jpeg", "data" to data, "width" to width, "height" to height))
        if (name != null) observation["appName"] = name
        return mapOf("available" to true, "observation" to observation)
      }
    } finally { image?.recycle(); full.recycle() }
  }

  /**
   * Main-thread handshake: where our own windows (face, bubble, drop target) are, to cover them in the image.
   * Runs after any pending hint clear on the same queue. Null when the session no longer allows a capture.
   */
  private fun ownWindows(session: String): List<ScreenRect>? {
    val result = CompletableFuture<List<ScreenRect>?>()
    main.post {
      if (result.isCancelled) return@post
      result.complete(CompanionBridge.service?.takeIf { it.sessionId == session && it.screenAccess && !it.isHidden }?.overlayAreas())
    }
    return try { result.get(500, TimeUnit.MILLISECONDS) } catch (_: Exception) { result.cancel(false); null }
  }

  @TargetApi(30)
  private fun screenshot(timeoutMs: Long): Pair<Bitmap?, String?> {
    if (timeoutMs <= 0) return null to "too_slow"
    val shot = CompletableFuture<Pair<Bitmap?, String?>>()
    try {
      takeScreenshot(Display.DEFAULT_DISPLAY, shots, object : TakeScreenshotCallback {
        override fun onSuccess(result: ScreenshotResult) {
          val bitmap = try { ScreenImageCapture.software(result) } catch (_: Exception) { null }
          if (!shot.complete(bitmap to (if (bitmap == null) "capture_failed" else null))) bitmap?.recycle()
        }
        override fun onFailure(errorCode: Int) { shot.complete(null to ScreenImageCapture.failure(errorCode)) }
      })
    } catch (_: SecurityException) { return null to "screenshot_not_allowed" }
    return try { shot.get(timeoutMs, TimeUnit.MILLISECONDS) } catch (_: Exception) {
      if (!shot.cancel(false)) runCatching { shot.getNow(null to null).first?.recycle() }
      null to "capture_failed"
    }
  }

  private fun nodeSnapshot(alias: String?, raw: ScreenRect? = null): ObservedNode? = synchronized(lock) {
    val node = nodes.find { if (alias != null) it.alias == alias else it.bounds == raw } ?: return@synchronized null
    @Suppress("DEPRECATION") node.copy(reference = AccessibilityNodeInfo.obtain(node.reference))
  }
  private fun unchanged(node: ObservedNode): Boolean {
    if (!node.reference.refresh() || observedControlLabel(node.reference) != node.label ||
      ScreenControlPolicy.role(node.reference.className?.toString()) != node.role) return false
    val rect = Rect(); node.reference.getBoundsInScreen(rect)
    return node.bounds == ScreenRect(rect.left, rect.top, rect.right, rect.bottom)
  }
  /** Worker queue: all IPC is outside the lock and the UI thread. Only painting returns to main. */
  internal fun point(session: String, id: String, revision: Long, nodeAlias: String?, raw: ScreenRect?): Boolean {
    val deadline = SystemClock.elapsedRealtime() + 1200
    if (!permitted(session) || magnified()) return false
    val frame = authority.active() ?: return false
    if (frame.pixels) return pointPixels(session, frame, id, revision, nodeAlias, raw, deadline)
    val node = nodeSnapshot(nodeAlias, raw) ?: return false
    try {
      val window = selection() ?: return false
      val root = window.root ?: return false
      val app = root.packageName?.toString().orEmpty()
      @Suppress("DEPRECATION") root.recycle()
      if (!unchanged(node)) return false
      val rect = node.bounds
      if (!authority.validate(id, revision, app, window.id, bounds(window), geometry(), rect, SystemClock.elapsedRealtime())) return false
      if (SystemClock.elapsedRealtime() >= deadline) return false
      return paint(frame, session, revision, rect, deadline) { pointedAlias = node.alias }
    } finally { @Suppress("DEPRECATION") node.reference.recycle() }
  }
  /**
   * Pixel frame: [raw] is already a device rect (root maps image x,y). No node or alias; the same fences as nodes
   * (session, lease, package, window, rotation, geometry, revision, TTL) plus the small controls under the target
   * centre must still be what was there at capture, or the same controls moved together by a scroll (the ring
   * follows them). Anything else draws nothing and leaves the screenshot usable for another point. Only paints
   * the existing hint; never taps or dispatches gestures.
   */
  private fun pointPixels(session: String, frame: ObservationFrame, id: String, revision: Long, alias: String?,
    raw: ScreenRect?, deadline: Long): Boolean {
    if (alias != null || raw == null || !raw.valid) return false
    val window = selection() ?: return false
    val root = window.root ?: return false
    val app = try { root.packageName?.toString().orEmpty() } catch (_: Exception) { "" }
    if (!authority.validate(id, revision, app, window.id, bounds(window), geometry(), raw, SystemClock.elapsedRealtime())) {
      @Suppress("DEPRECATION") root.recycle(); return false
    }
    val captured = synchronized(lock) { if (authority.active()?.id == frame.id) prints else null }
    if (captured == null) { @Suppress("DEPRECATION") root.recycle(); return false }
    val screen = frame.geometry.screen
    val target = locate(root, window.id, ScreenImagePlan.target(captured, raw, screen), raw, screen) ?: return false
    if (SystemClock.elapsedRealtime() >= deadline) return false
    return paint(frame, session, revision, target.rect, deadline) { pointed = target }
  }
  /**
   * Where [expected] is now: still under [rect], or moved together to one new spot. Takes ownership of [root].
   * The full scan only runs when the quick check under the centre fails.
   */
  private fun locate(root: AccessibilityNodeInfo, windowId: Int, expected: Set<NodePrint>, rect: ScreenRect, screen: ScreenRect): Pointed? {
    val here = ScreenImageCapture.printsAt(root, rect) ?: return null
    if (ScreenImagePlan.target(here, rect, screen) == expected) return Pointed(rect, expected)
    val scan = ScreenImageCapture.scan(windows, windowId)
    if (!scan.complete) return null
    val moved = ScreenImagePlan.relocate(expected, rect, scan.prints, screen) ?: return null
    return Pointed(moved, ScreenImagePlan.target(scan.prints, moved, screen))
  }
  /** Main thread re-checks the live frame and session right before drawing. [painted] runs under lock. */
  private fun paint(frame: ObservationFrame, session: String, revision: Long, rect: ScreenRect, deadline: Long, painted: () -> Unit): Boolean {
    val result = CompletableFuture<Boolean>()
    main.post {
      if (result.isCancelled) return@post
      val live = authority.active()
      val service = CompanionBridge.service
      val valid = live != null && live.id == frame.id && live.revision == revision && SystemClock.elapsedRealtime() < minOf(deadline, live.expiresAt) &&
        active === this && service != null && service.sessionId == session && service.screenAccess && !service.isHidden
      val shown = valid && runCatching { surface?.show(rect) == true }.getOrDefault(false)
      if (shown) synchronized(lock) { painted() }
      result.complete(shown)
    }
    return try { result.get(500, TimeUnit.MILLISECONDS) } catch (_: Exception) { result.cancel(false); false }
  }
  internal fun clear(reason: String) {
    if (reason == "stopped") lastFailure = null // A new accompaniment starts without the last one's outcome.
    val previous = synchronized(lock) {
      val old = authority.active()
      authority.invalidate(); recycle(nodes); nodes = emptyList(); pointedAlias = null
      prints = emptyList(); pointed = null; old
    }
    main.post {
      surface?.clear(); main.removeCallbacks(expire)
      if (active === this) serviceInfo = serviceInfo.apply { eventTypes = 0 }
      if (previous != null && reason != "reobserved") CompanionBridge.service?.let { service ->
        CompanionBridge.publish(CompanionBridge.status(service) + mapOf("action" to "screen_invalidated", "observationId" to previous.id))
      }
    }
  }
  private fun recycle(values: List<ObservedNode>) { for (node in values) { @Suppress("DEPRECATION") node.reference.recycle() } }
  private fun unavailable(reason: String): Map<String, Any?> = mapOf("available" to false, "reason" to reason)
  /** Keeps the status truthful after each request; Ayuda shows it instead of «Encendida» while it fails. */
  private fun remember(result: Map<String, Any?>) {
    // Access, turned off and an ended turn are already in the status; only how a real attempt ended is kept.
    val failure = if (result["available"] == true) null
      else (result["reason"] as? String)?.takeIf { it !in setOf("busy", "accessibility_off", "screen_off", "permission_required") } ?: return
    if (failure == lastFailure) return
    lastFailure = failure
    main.post { CompanionBridge.service?.let { CompanionBridge.publish(CompanionBridge.status(it)) } }
  }
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    val frame = authority.active() ?: return
    if (event == null) { clear("event"); return }
    val type = event.eventType
    if (frame.pixels) {
      // A screenshot is not invalidated by an event alone: a banner that turns by itself, a video, a scroll or our
      // own face/bubble fire them all the time. The check decides: app or window switch → invalid; the ring's
      // target moved → the ring follows; gone → only the ring goes.
      if ((type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED || type == AccessibilityEvent.TYPE_VIEW_SCROLLED) &&
        event.windowId != frame.windowId) return
      schedulePixelCheck()
      return
    }
    if (type == AccessibilityEvent.TYPE_VIEW_SCROLLED && event.windowId == frame.windowId ||
      type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && event.packageName?.toString() != packageName) {
      clear("window"); return
    }
    if (!checking.compareAndSet(false, true)) return
    runCatching { checks.execute {
      try {
        if (authority.active()?.id != frame.id) return@execute
        if (type == AccessibilityEvent.TYPE_WINDOWS_CHANGED) {
          val selected = selection()
          val changed = selected?.id != frame.windowId || bounds(selected) != frame.window || geometry() != frame.geometry
          if (changed && authority.active()?.id == frame.id) clear("window")
        } else if (type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
          val alias = synchronized(lock) { pointedAlias }
          if (alias != null) nodeSnapshot(alias)?.let { node ->
            try { if (!unchanged(node) && authority.active()?.id == frame.id) clear("content") }
            finally { @Suppress("DEPRECATION") node.reference.recycle() }
          }
        }
      } catch (_: Exception) { if (authority.active()?.id == frame.id) clear("unavailable") }
      finally { checking.set(false) }
    } }.onFailure { checking.set(false); clear("unavailable") }
  }
  /** Coalesces bursts: one check in flight, and a change arriving during it schedules exactly one more. */
  private fun schedulePixelCheck() {
    pixelDirty.set(true)
    if (!pixelChecking.compareAndSet(false, true)) return
    runCatching { checks.execute { drainPixelChecks() } }.onFailure { pixelChecking.set(false); clear("unavailable") }
  }
  private fun drainPixelChecks() {
    try {
      while (pixelDirty.getAndSet(false)) {
        val frame = authority.active()?.takeIf { it.pixels } ?: return
        val reason = try { pixelChange(frame) } catch (_: Exception) { "unavailable" }
        if (reason != null) { if (authority.active()?.id == frame.id) clear(reason); return }
      }
    } finally {
      pixelChecking.set(false)
      if (pixelDirty.get() && authority.active()?.pixels == true) schedulePixelCheck()
    }
  }
  /**
   * App switch, resize, rotation or keyboard → "window" (the screenshot is no longer the screen). Otherwise the
   * screenshot stays; a ring on screen follows its target if it moved together, or is removed if it is gone.
   */
  private fun pixelChange(frame: ObservationFrame): String? {
    val selected = selection() ?: return "window"
    if (selected.id != frame.windowId || bounds(selected) != frame.appWindow || geometry() != frame.geometry) return "window"
    val shown = synchronized(lock) { pointed } ?: return null
    val root = selected.root
    val now = if (root == null) null else locate(root, selected.id, shown.target, shown.rect, frame.geometry.screen)
    if (now == shown) return null
    main.post {
      synchronized(lock) { if (authority.active()?.id != frame.id || pointed !== shown) return@post }
      val drawn = now != null && runCatching { surface?.show(now.rect) == true }.getOrDefault(false)
      if (!drawn) surface?.hide()
      synchronized(lock) { if (authority.active()?.id == frame.id && pointed === shown) pointed = if (drawn) now else null }
    }
    return null
  }
  override fun onConfigurationChanged(newConfig: Configuration) { super.onConfigurationChanged(newConfig); clear("configuration") }
  override fun onInterrupt() { clear("interrupted") }
  override fun onUnbind(intent: Intent?): Boolean {
    clear("disabled")
    if (active === this) {
      active = null
      // Turned off in Android settings: screenAccess reads false now; the person's own choice for the session is kept.
      CompanionBridge.service?.let { CompanionBridge.publish(CompanionBridge.status(it)) }
    }
    return super.onUnbind(intent)
  }
  override fun onDestroy() {
    clear("destroyed"); surface?.close(); surface = null
    magnificationController.removeListener(magnification)
    if (active === this) active = null
    checks.shutdownNow(); captures.shutdownNow(); shots.shutdownNow()
    super.onDestroy()
  }
}
