package expo.modules.mundocompanion

import android.accessibilityservice.AccessibilityService
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorSpace
import android.graphics.Paint
import android.graphics.Rect
import android.os.SystemClock
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import android.annotation.TargetApi
import java.io.ByteArrayOutputStream
import java.util.ArrayDeque
import java.util.Objects

/**
 * Android half of one requested screenshot. Everything stays in memory: no file, log, database or cache.
 * Bitmaps are recycled by the caller; hardware buffers are closed here.
 */
internal object ScreenImageCapture {
  /**
   * A busy chat (videos, stickers, a long thread) answers accessibility calls slowly: each pass gets up to a
   * second and never past the request's own [scan] deadline; the request as a whole still ends at 4 s.
   */
  private const val SCAN_NODES = 4000
  private const val SCAN_MS = 1000L
  private const val POINT_NODES = 400
  private const val POINT_MS = 150L
  private const val MASK_COLOR = 0xFF8A9099.toInt()

  fun failure(code: Int): String = when (code) {
    AccessibilityService.ERROR_TAKE_SCREENSHOT_NO_ACCESSIBILITY_ACCESS -> "screenshot_not_allowed"
    AccessibilityService.ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT -> "too_soon"
    AccessibilityService.ERROR_TAKE_SCREENSHOT_SECURE_WINDOW -> "secure_window"
    else -> "capture_failed"
  }

  /** Software copy of the shot; the wrapped hardware bitmap is recycled and the HardwareBuffer always closed. */
  @TargetApi(30)
  fun software(result: AccessibilityService.ScreenshotResult): Bitmap? {
    val buffer = result.hardwareBuffer
    try {
      val wrapped = Bitmap.wrapHardwareBuffer(buffer, result.colorSpace) ?: return null
      try { return wrapped.copy(Bitmap.Config.ARGB_8888, false) } finally { wrapped.recycle() }
    } finally { buffer.close() }
  }

  /** Scaled sRGB copy, filtered; the source is untouched. */
  fun render(source: Bitmap, width: Int, height: Int): Bitmap {
    val out = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888, false, ColorSpace.get(ColorSpace.Named.SRGB))
    Canvas(out).drawBitmap(source, null, Rect(0, 0, width, height), Paint(Paint.FILTER_BITMAP_FLAG or Paint.DITHER_FLAG))
    return out
  }

  /** Opaque neutral blocks over password fields (geometry only). */
  fun mask(image: Bitmap, rects: List<ScreenRect>) {
    if (rects.isEmpty()) return
    val canvas = Canvas(image)
    val paint = Paint().apply { color = MASK_COLOR; style = Paint.Style.FILL; isAntiAlias = false }
    for (r in rects) canvas.drawRect(r.left.toFloat(), r.top.toFloat(), r.right.toFloat(), r.bottom.toFloat(), paint)
  }

  /** Samples a grid of the app area (in [image] pixels) and asks the pure rule whether it is a blanked secure layer. */
  fun blanked(image: Bitmap, region: ScreenRect): Boolean {
    val area = ScreenRect(region.left.coerceAtLeast(0), region.top.coerceAtLeast(0),
      region.right.coerceAtMost(image.width), region.bottom.coerceAtMost(image.height))
    if (!area.valid) return true
    val columns = minOf(32, area.right - area.left)
    val rows = minOf(64, area.bottom - area.top)
    val samples = IntArray(columns * rows)
    for (row in 0 until rows) for (column in 0 until columns) {
      val x = area.left + ((2 * column + 1) * (area.right - area.left)) / (2 * columns)
      val y = area.top + ((2 * row + 1) * (area.bottom - area.top)) / (2 * rows)
      samples[row * columns + column] = image.getPixel(x, y)
    }
    return ScreenImagePlan.blanked(samples)
  }

  fun jpeg(image: Bitmap, quality: Int): ByteArray? {
    val out = ByteArrayOutputStream(256 * 1024)
    return if (image.compress(Bitmap.CompressFormat.JPEG, quality, out)) out.toByteArray() else null
  }

  /**
   * One bounded pass over visible nodes of every non-keyboard window. Invisible subtrees are pruned; password
   * nodes contribute only their bounds. Prints are kept only for the captured [target] window. Our own ring
   * (an accessibility overlay) has nothing to mask and is skipped.
   */
  fun scan(windows: List<AccessibilityWindowInfo>, target: Int, deadline: Long = Long.MAX_VALUE): ScreenScan {
    val started = SystemClock.elapsedRealtime()
    val until = minOf(started + SCAN_MS, deadline)
    val prints = ArrayList<NodePrint>()
    val passwords = ArrayList<ScreenRect>()
    val rect = Rect()
    var visited = 0
    for (window in windows) {
      if (window.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD || window.type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY) continue
      val root = window.root ?: continue
      val queue = ArrayDeque<AccessibilityNodeInfo>().apply { add(root) }
      try {
        while (queue.isNotEmpty()) {
          if (visited >= SCAN_NODES || SystemClock.elapsedRealtime() >= until) return ScreenScan(prints, passwords, false)
          val node = queue.removeFirst()
          visited++
          try {
            if (!node.isVisibleToUser) continue
            node.getBoundsInScreen(rect)
            val bounds = ScreenRect(rect.left, rect.top, rect.right, rect.bottom)
            if (node.isPassword) { if (bounds.valid) passwords.add(bounds); continue }
            if (window.id == target) prints.add(print(node, bounds))
            for (i in 0 until node.childCount) node.getChild(i)?.let { queue.add(it) }
          } finally { @Suppress("DEPRECATION") node.recycle() }
        }
      } finally { for (pending in queue) { @Suppress("DEPRECATION") pending.recycle() } }
    }
    return ScreenScan(prints, passwords, true)
  }

  /**
   * Prints of the visible nodes containing [target]'s centre, with the same rules as [scan]. Takes ownership of
   * [root] (recycled here). Null when the bounded walk could not finish: the caller treats it as changed.
   */
  fun printsAt(root: AccessibilityNodeInfo, target: ScreenRect): Set<NodePrint>? {
    val started = SystemClock.elapsedRealtime()
    val x = target.centerX
    val y = target.centerY
    val result = HashSet<NodePrint>()
    val queue = ArrayDeque<AccessibilityNodeInfo>().apply { add(root) }
    val rect = Rect()
    var visited = 0
    try {
      while (queue.isNotEmpty()) {
        if (visited++ >= POINT_NODES || SystemClock.elapsedRealtime() - started >= POINT_MS) return null
        val node = queue.removeFirst()
        try {
          if (!node.isVisibleToUser) continue
          node.getBoundsInScreen(rect)
          val bounds = ScreenRect(rect.left, rect.top, rect.right, rect.bottom)
          if (node.isPassword || !bounds.contains(x, y)) continue
          result.add(print(node, bounds))
          for (i in 0 until node.childCount) node.getChild(i)?.let { queue.add(it) }
        } finally { @Suppress("DEPRECATION") node.recycle() }
      }
    } finally { for (pending in queue) { @Suppress("DEPRECATION") pending.recycle() } }
    return result
  }

  /** Hash only: never stored as text, never exported. Editable content (what the person types) is not read. */
  @Suppress("DEPRECATION") // isChecked keeps API 26–35 working; the tri-state getChecked() is API 36 only.
  private fun print(node: AccessibilityNodeInfo, bounds: ScreenRect): NodePrint {
    val content = if (node.isEditable) Objects.hash(node.isEnabled)
      else Objects.hash(node.text?.toString(), node.contentDescription?.toString(), node.isChecked, node.isSelected, node.isEnabled)
    return NodePrint(bounds, node.className?.toString().orEmpty(), content)
  }
}
