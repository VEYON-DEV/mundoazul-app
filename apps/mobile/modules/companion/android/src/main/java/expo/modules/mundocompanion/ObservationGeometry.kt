package expo.modules.mundocompanion

internal data class ScreenRect(val left: Int, val top: Int, val right: Int, val bottom: Int) {
  val valid get() = right > left && bottom > top
  val centerX get() = left + (right - left) / 2
  val centerY get() = top + (bottom - top) / 2
  val width get() = right - left
  val height get() = bottom - top
  val area get() = if (valid) width.toLong() * height else 0L
  fun shift(dx: Int, dy: Int) = ScreenRect(left + dx, top + dy, right + dx, bottom + dy)
  fun inside(other: ScreenRect) = valid && left >= other.left && top >= other.top && right <= other.right && bottom <= other.bottom
  fun contains(x: Int, y: Int) = x >= left && x < right && y >= top && y < bottom
  fun local(originX: Int, originY: Int) = ScreenRect(left - originX, top - originY, right - originX, bottom - originY)
  fun map() = mapOf("left" to left, "top" to top, "right" to right, "bottom" to bottom)
}
internal data class ScreenGeometry(
  val widthPx: Int, val heightPx: Int, val rotation: Int, val densityDpi: Int,
  val bars: List<ScreenRect>, val keyboard: ScreenRect?, val cutout: List<ScreenRect>,
) {
  val screen get() = ScreenRect(0, 0, widthPx, heightPx)
  val valid get() = widthPx in 1..12000 && heightPx in 1..12000 && rotation in 0..3 && densityDpi in 1..2000
  fun map() = mapOf("widthPx" to widthPx, "heightPx" to heightPx, "rotation" to rotation, "densityDpi" to densityDpi,
    "bars" to bars.map { it.map() }, "keyboard" to keyboard?.map(), "cutout" to cutout.map { it.map() })
}
/**
 * [window] is what the observation exports. A pixel frame exports the whole screen (the image covers it and the
 * keyboard may be visible) and keeps the captured app window in [appWindow] only to detect a switch or a resize.
 */
internal data class ObservationFrame(val id: String, val revision: Long, val packageName: String, val windowId: Int,
  val window: ScreenRect, val geometry: ScreenGeometry, val expiresAt: Long,
  val pixels: Boolean = false, val appWindow: ScreenRect = window) {
  val validForMs get() = if (pixels) ObservationAuthority.PIXEL_TTL_MS else ObservationAuthority.NODE_TTL_MS
}

/** Independent of Android drawing. Every source/geometry change invalidates all previous hints. */
internal class ObservationAuthority {
  companion object {
    const val NODE_TTL_MS = 15000L
    const val PIXEL_TTL_MS = 30000L
  }
  private var revision = 0L
  private var current: ObservationFrame? = null
  @Synchronized fun revision() = revision
  @Synchronized fun invalidate() { revision++; current = null }
  @Synchronized fun publish(id: String, expectedRevision: Long, app: String, window: Int, bounds: ScreenRect,
    geometry: ScreenGeometry, now: Long, pixels: Boolean = false): ObservationFrame? {
    if (revision != expectedRevision || !geometry.valid || !bounds.inside(geometry.screen)) return null
    val frame = if (pixels) ObservationFrame(id, revision, app, window, geometry.screen, geometry, now + PIXEL_TTL_MS, true, bounds)
      else ObservationFrame(id, revision, app, window, bounds, geometry, now + NODE_TTL_MS)
    return frame.also { current = it }
  }
  /** A node frame only accepts rects inside the app window; a pixel frame accepts any device rect on screen (keyboard too). */
  @Synchronized fun validate(id: String, expectedRevision: Long, app: String, window: Int, bounds: ScreenRect,
    geometry: ScreenGeometry, rect: ScreenRect, now: Long): Boolean {
    val frame = current ?: return false
    return frame.id == id && frame.revision == expectedRevision && frame.packageName == app && frame.windowId == window &&
      frame.appWindow == bounds && frame.geometry == geometry && geometry.valid && now < frame.expiresAt &&
      rect.inside(geometry.screen) && (frame.pixels || rect.inside(bounds))
  }
  @Synchronized fun active() = current
}
