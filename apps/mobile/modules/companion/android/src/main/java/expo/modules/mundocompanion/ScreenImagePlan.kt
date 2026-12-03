package expo.modules.mundocompanion

/**
 * In-memory fingerprint of one visible node of the captured window: bounds, class and a hash of its
 * non-editable text/description/state. Never exported; password and editable content is never read.
 */
internal data class NodePrint(val bounds: ScreenRect, val role: String, val content: Int)

/** Visible password geometry (to mask) and in-memory prints of the captured window. Incomplete scans are refused. */
internal data class ScreenScan(val prints: List<NodePrint>, val passwords: List<ScreenRect>, val complete: Boolean)

/** Pure rules for one requested screenshot: size, projection, refusal of blanked (secure) content, encoding budget. */
internal object ScreenImagePlan {
  const val MAX_WIDTH = 1024
  const val MAX_HEIGHT = 2400
  const val MIN_SIDE = 64
  const val MAX_BYTES = 600_000
  const val MASK_PAD_PX = 6
  val QUALITIES = listOf(82, 72, 62, 52, 42)
  val SHRINKS = listOf(1f, 0.8f, 0.64f)

  /** Mask safety needs stable layout; a live timer changing its text does not move a password field. */
  fun sameLayout(before: Collection<NodePrint>, after: Collection<NodePrint>): Boolean =
    before.map { it.bounds to it.role }.toSet() == after.map { it.bounds to it.role }.toSet()

  /**
   * The masks describe the screenshot when no password field moved during it. With a password field on screen
   * the whole layout must hold still; without one, a rotating banner, a video or a scroll cannot uncover anything
   * the masks should have hidden, so the shot is kept instead of failing as "changed".
   */
  fun masksHold(before: ScreenScan, after: ScreenScan): Boolean =
    before.passwords.toSet() == after.passwords.toSet() &&
      (before.passwords.isEmpty() || sameLayout(before.prints, after.prints))

  /** Changed content is unverifiable for pointing; retain both anchors so neither state can falsely match. */
  fun anchors(before: Collection<NodePrint>, after: Collection<NodePrint>): List<NodePrint> = (before + after).distinct()

  /** Same aspect and orientation as the screen, never upscaled; null when a side would leave the schema range. */
  fun size(width: Int, height: Int, shrink: Float = 1f): Pair<Int, Int>? {
    if (width <= 0 || height <= 0 || shrink <= 0f || shrink > 1f) return null
    val scale = minOf(1.0, MAX_WIDTH.toDouble() / width, MAX_HEIGHT.toDouble() / height) * shrink
    val w = Math.round(width * scale).toInt()
    val h = Math.round(height * scale).toInt()
    return if (w < MIN_SIDE || h < MIN_SIDE || w > MAX_WIDTH || h > MAX_HEIGHT) null else w to h
  }

  /** The screenshot must be the whole screen in the same orientation; otherwise image px cannot map back to device px. */
  fun matches(shotWidth: Int, shotHeight: Int, geometry: ScreenGeometry): Boolean {
    if (shotWidth <= 0 || shotHeight <= 0 || !geometry.valid) return false
    if ((shotWidth > shotHeight) != (geometry.widthPx > geometry.heightPx)) return false
    val shot = shotWidth.toDouble() / shotHeight
    val screen = geometry.widthPx.toDouble() / geometry.heightPx
    return kotlin.math.abs(shot - screen) <= screen * 0.01
  }

  /** Device rect → padded rect in another raster of the same screen, clipped; null when nothing of it lands there. */
  fun project(rect: ScreenRect, fromW: Int, fromH: Int, toW: Int, toH: Int, pad: Int): ScreenRect? {
    if (!rect.valid || fromW <= 0 || fromH <= 0 || toW <= 0 || toH <= 0) return null
    val sx = toW.toDouble() / fromW
    val sy = toH.toDouble() / fromH
    val out = ScreenRect(
      kotlin.math.floor((rect.left - pad) * sx).toInt().coerceAtLeast(0),
      kotlin.math.floor((rect.top - pad) * sy).toInt().coerceAtLeast(0),
      kotlin.math.ceil((rect.right + pad) * sx).toInt().coerceAtMost(toW),
      kotlin.math.ceil((rect.bottom + pad) * sy).toInt().coerceAtMost(toH),
    )
    return out.takeIf { it.valid }
  }

  /**
   * A display capture paints FLAG_SECURE layers pure black. A near-totally black app area is refused, never sent
   * as if it were the screen. Too few samples to judge is also a refusal.
   */
  fun blanked(samples: IntArray): Boolean {
    if (samples.size < 64) return true
    val dark = samples.count { (it shr 16 and 0xff) <= 3 && (it shr 8 and 0xff) <= 3 && (it and 0xff) <= 3 }
    return dark >= samples.size * 0.985
  }

  /** First attempt whose encoding fits the byte budget; null when none does (the capture is then unavailable). */
  fun <A> firstWithin(attempts: List<A>, encode: (A) -> ByteArray?): Pair<A, ByteArray>? {
    for (attempt in attempts) {
      val bytes = encode(attempt) ?: continue
      if (bytes.isNotEmpty() && bytes.size <= MAX_BYTES) return attempt to bytes
    }
    return null
  }

  /** Prints whose bounds contain the target's centre: what the person would actually touch there. */
  fun at(prints: Collection<NodePrint>, rect: ScreenRect): Set<NodePrint> {
    val x = rect.centerX
    val y = rect.centerY
    return prints.filterTo(HashSet()) { it.bounds.contains(x, y) }
  }

  /**
   * What identifies the target: the controls under its centre that are smaller than a third of the screen
   * (the button, its row or card). Full-screen containers are left out, so a carousel, list or video
   * changing elsewhere in them does not count as the target changing. With nothing that small under the
   * centre, every node there counts.
   */
  fun target(prints: Collection<NodePrint>, rect: ScreenRect, screen: ScreenRect): Set<NodePrint> {
    val under = at(prints, rect)
    val limit = screen.area / 3
    val local = under.filterTo(HashSet()) { it.bounds.area <= limit }
    return local.ifEmpty { under }
  }

  /**
   * Where a target went when the same small controls all moved together by one offset (the person scrolled):
   * the rect shifted by it. Null when the target is gone, changed, is ambiguous (two identical rows) or its
   * new spot is off screen or covered by something new; the caller then draws nothing.
   */
  fun relocate(expected: Set<NodePrint>, rect: ScreenRect, current: Collection<NodePrint>, screen: ScreenRect): ScreenRect? {
    val limit = screen.area / 3
    if (expected.isEmpty() || expected.any { it.bounds.area > limit }) return null
    val anchor = expected.minByOrNull { it.bounds.area } ?: return null
    val live = current.toHashSet()
    val shifts = current.asSequence()
      .filter { it.role == anchor.role && it.content == anchor.content && it.bounds.width == anchor.bounds.width && it.bounds.height == anchor.bounds.height }
      .map { (it.bounds.left - anchor.bounds.left) to (it.bounds.top - anchor.bounds.top) }
      .filter { (dx, dy) -> expected.all { live.contains(it.copy(bounds = it.bounds.shift(dx, dy))) } }
      .toSet()
    val (dx, dy) = shifts.singleOrNull() ?: return null
    val moved = rect.shift(dx, dy)
    if (!moved.inside(screen)) return null
    val shifted = expected.mapTo(HashSet()) { it.copy(bounds = it.bounds.shift(dx, dy)) }
    return moved.takeIf { target(current, it, screen) == shifted }
  }
}
