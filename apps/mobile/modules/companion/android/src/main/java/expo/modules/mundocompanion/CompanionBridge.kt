package expo.modules.mundocompanion

import android.content.Context
import android.app.role.RoleManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import com.facebook.react.bridge.ReactContext
import expo.modules.kotlin.Promise
import java.lang.ref.WeakReference

internal data class CompanionStart(
  val sessionId: String,
  val portraits: Map<String, String>,
  val react: WeakReference<ReactContext>,
  val promise: Promise,
  val head: CompanionHead? = null
)

/** Process-local, main-thread mailbox. Never recreates an account or JS runtime. */
internal object CompanionBridge {
  val main = Handler(Looper.getMainLooper())
  var pending: CompanionStart? = null
  @Volatile var service: CompanionService? = null
  var emit: ((Map<String, Any?>) -> Unit)? = null

  fun publish(event: Map<String, Any?>): Boolean = try {
    val listener = emit
    if (listener == null) false else { listener(event); true }
  } catch (_: Exception) {
    // Runtime teardown may precede Service.onDestroy; no payload is logged.
    false
  }

  fun status(context: Context, reason: String = "ready", id: String? = service?.sessionId) = mapOf(
    "active" to (service?.sessionId != null), "sessionId" to id,
    "overlayAllowed" to Settings.canDrawOverlays(context), "reason" to reason,
    "captureEpoch" to service?.captureEpoch, "headRevision" to service?.headRevision, "captureReady" to (service?.captureReady == true),
    "hidden" to (service?.isHidden == true), "wakeSupported" to WakeModel.available(context),
    "wakeEnabled" to (service?.wake?.enabled == true), "wakeListening" to (service?.wake?.listening == true), "wakeReason" to (service?.wake?.reason ?: "off"),
    "screenAllowed" to (CompanionObservationService.active != null), "screenEnabled" to (service?.screenAccess == true),
    // Why it cannot look even when on: this Android, the screenshot permission, or how the last request ended.
    "screenIssue" to CompanionObservationService.active?.issue(),
    "assistantSelected" to (Build.VERSION.SDK_INT >= 29 && context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_ASSISTANT) == true)
  )

  fun stopPending(id: String) {
    val start = pending?.takeIf { it.sessionId == id } ?: return
    pending = null
    start.promise.reject("COMPANION_CANCELLED", "Se canceló el acompañamiento.", null)
  }

  fun stop(id: String) {
    stopPending(id)
    service?.takeIf { it.sessionId == id }?.finish("stopped")
  }
}
