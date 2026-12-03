package expo.modules.mundocompanion

import android.graphics.Rect
import android.os.SystemClock
import android.view.accessibility.AccessibilityNodeInfo
import java.util.ArrayDeque

internal data class ObservedNode(val alias: String, val label: String, val role: String, val bounds: ScreenRect,
  val clickable: Boolean, val editable: Boolean, val reference: AccessibilityNodeInfo) {
  fun map() = mapOf("alias" to alias, "label" to label, "role" to role, "bounds" to bounds.map(), "clickable" to clickable, "editable" to editable)
}
internal fun observedControlLabel(node: AccessibilityNodeInfo): String? {
  if (node.isPassword) return null
  if (!node.isEditable) ScreenControlPolicy.resourceLabel(node.viewIdResourceName,
    node.packageName?.toString(), node.className?.toString(), node.isClickable)?.let { return it }
  val raw = if (node.isEditable) null else node.contentDescription?.takeIf { it.isNotBlank() } ?: node.text
  if (raw != null && raw.length > 60) return null
  return ScreenControlPolicy.label(raw?.toString(), node.isEditable)
}

/** One requested bounded traversal. Never exports password or editable content, IDs or whole trees. */
internal fun observationNodes(root: AccessibilityNodeInfo, screen: ScreenRect): List<ObservedNode> {
  data class Pending(val node: AccessibilityNodeInfo, val depth: Int, val actionableAncestor: Boolean)
  val queue = ArrayDeque<Pending>()
  val result = ArrayList<ObservedNode>()
  queue.add(Pending(root, 0, false))
  val started = SystemClock.elapsedRealtime()
  var visited = 0
  var queued = 1
  try {
    while (queue.isNotEmpty() && visited++ < 300 && result.size < 100 && SystemClock.elapsedRealtime() - started < 120) {
      val (node, depth, actionableAncestor) = queue.removeFirst()
      try {
        if (!node.isPassword && !node.isEditable && depth < 24) for (i in 0 until minOf(node.childCount, 40)) {
          if (queued >= 300 || SystemClock.elapsedRealtime() - started >= 120) break
          node.getChild(i)?.let { queue.add(Pending(it, depth + 1, actionableAncestor || node.isClickable)); queued++ }
        }
        if (!node.isVisibleToUser || node.isPassword) continue
        if (!node.isEditable && node.childCount > 0) continue
        if (!node.isEditable && !node.isClickable && !actionableAncestor) continue
        val label = observedControlLabel(node) ?: continue
        val rect = Rect(); node.getBoundsInScreen(rect)
        val bounds = ScreenRect(rect.left, rect.top, rect.right, rect.bottom)
        if (!bounds.inside(screen)) continue
        @Suppress("DEPRECATION") val reference = AccessibilityNodeInfo.obtain(node)
        result.add(ObservedNode("elemento-${result.size + 1}", label, ScreenControlPolicy.role(node.className?.toString()),
          bounds, node.isClickable, node.isEditable, reference))
      } finally { @Suppress("DEPRECATION") node.recycle() }
    }
  } finally { for (pending in queue) { @Suppress("DEPRECATION") pending.node.recycle() } }
  return result
}
