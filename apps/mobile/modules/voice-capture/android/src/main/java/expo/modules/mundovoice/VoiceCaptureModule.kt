package expo.modules.mundovoice

import android.Manifest
import android.content.pm.PackageManager
import com.facebook.react.bridge.ReactContext
import com.facebook.react.common.LifecycleState
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.mundocompanion.CompanionCaptureAuthority

/** Captura solo de turnos explícitos, independiente del servicio STT de Android. */
class VoiceCaptureModule : Module() {
  private val capture = PcmCapture({ sendEvent("capture", it) }, { id -> releaseGrant(id) })
  private data class CaptureLease(val id: String, val owner: String?, val epoch: Long?, val grant: AutoCloseable)
  @Volatile private var lease: CaptureLease? = null
  private val captureLock = Any()
  private val cancellation = java.util.concurrent.Executors.newSingleThreadExecutor { task -> Thread(task, "MundoAzulVoiceCancellation").apply { isDaemon = true } }
  private fun releaseGrant(captureId: String? = null) {
    synchronized(captureLock) {
      val current = lease ?: return
      if (captureId != null && current.id != captureId || capture.isReading(current.id)) return
      lease = null; current.grant.close()
    }
  }
  private fun cancelCapture(id: String) { capture.cancel(id); releaseGrant(id) }
  private fun cancelAll() { capture.cancelAll(); releaseGrant();check(!capture.isReading(null)) { "capture-stopping" } }
  private fun checkCaptureAuthority() {
    val current = lease ?: return
    val owner = current.owner ?: return
    if (!CompanionCaptureAuthority.isAllowed(owner, current.epoch ?: -1)) {
      cancelAll()
      error("capture-owner-required")
    }
  }
  private fun startInApp(id: String, wake: Long?) {
    val react = appContext.reactContext as? ReactContext
    val activity = appContext.currentActivity
    check(react != null && activity != null && react.lifecycleState == LifecycleState.RESUMED &&
      !activity.isFinishing && !activity.isDestroyed) { "capture-foreground-required" }
    check(activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { "capture-permission-required" }
    require(id.matches(Regex("[a-fA-F0-9-]{36}"))) { "capture-invalid-id" }
    synchronized(captureLock) {
      check(lease == null) { "capture-busy" }
      val grant = CompanionCaptureAuthority.acquireForeground(id) { cancelCapture(id) }
      lease = CaptureLease(id, null, null, grant)
      // Solo el turno de ese llamado recibe lo dicho con «hola»; un toque cualquiera lo borra.
      val carried = if (wake != null) CompanionCaptureAuthority.takeAppCarried(wake) else { CompanionCaptureAuthority.dropAppCarried(); null }
      try { capture.start(id, carried) { CompanionCaptureAuthority.foregroundAllowed(id) } }
      catch (error: Exception) { releaseGrant(id); throw error }
      finally { carried?.fill(0) }
    }
  }
  override fun definition() = ModuleDefinition {
    Name("MundoVoiceCapture")
    Events("capture")
    OnDestroy { cancellation.execute { runCatching { cancelAll() } }; cancellation.shutdown() }
    OnActivityEntersBackground {
      val current = lease
      if (current != null && current.owner?.let { CompanionCaptureAuthority.isAllowed(it, current.epoch ?: -1) } != true) {
        cancellation.execute { runCatching { cancelCapture(current.id) } }
      }
    }
    AsyncFunction("start") { id: String -> startInApp(id, null) }
    /** El turno que abrió un «hola» dentro de la app ([wake]): empieza con lo dicho junto al llamado, si lo hubo. */
    AsyncFunction("startAfterWake") { id: String, wake: Long -> startInApp(id, wake) }
    AsyncFunction("startForCompanion") { id: String, sessionId: String, epoch: Long ->
      require(id.matches(Regex("[a-fA-F0-9-]{36}"))) { "capture-invalid-id" }
      synchronized(captureLock) {
        check(lease == null) { "capture-busy" }
        val grant = CompanionCaptureAuthority.acquire(sessionId, epoch) { cancelCapture(id) }
        lease = CaptureLease(id, sessionId, epoch, grant)
        // «Oye, ¿puedes ver mi pantalla?» de un tirón: lo dicho con el llamado abre este turno (solo el de esa llamada).
        val carried = CompanionCaptureAuthority.takeCarried(sessionId, epoch)
        try { capture.start(id, carried) { CompanionCaptureAuthority.isAllowed(sessionId, epoch) } }
        catch (error: Exception) { releaseGrant(id); throw error }
        finally { carried?.fill(0) }
      }
    }
    AsyncFunction("snapshot") { id: String ->
      checkCaptureAuthority(); capture.snapshot(id)
    }
    AsyncFunction("stop") { id: String ->
      try { checkCaptureAuthority(); capture.stop(id) } finally { releaseGrant(id) }
    }
    AsyncFunction("cancel") { id: String ->
      try { capture.cancel(id) } finally { releaseGrant(id) }
    }
  }
}
