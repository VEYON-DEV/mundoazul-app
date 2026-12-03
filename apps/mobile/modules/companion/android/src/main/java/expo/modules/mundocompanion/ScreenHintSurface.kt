package expo.modules.mundocompanion

/**
 * The visual half of a screen hint. Bounds, window, alias, TTL and revision belong to the
 * observation authority; a surface only paints an already validated physical rect and never
 * touches, gestures, captures or reads nodes. All calls arrive on the main thread.
 */
internal interface ScreenHintSurface {
  /** Adds an empty, non-touchable window so a later show() can project onto a laid-out view. */
  fun prepare() {}
  /** True only when the window is attached, laid out and the projected rect is drawable. Never a completion receipt. */
  fun show(rect: ScreenRect): Boolean
  /** Removes the drawing but keeps the window ready, so another show() in the same observation can draw at once. */
  fun hide() = clear()
  /** Removes the drawing and any pending rect; the next hint needs prepare() again. */
  fun clear()
  fun close()
}
internal object ScreenHintSurfaceFactory {
  var create: ((CompanionObservationService) -> ScreenHintSurface)? = { AccessibilityHintSurface(it) }
}
