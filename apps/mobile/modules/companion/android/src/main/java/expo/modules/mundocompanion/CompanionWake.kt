package expo.modules.mundocompanion

import android.os.SystemClock

/** Main-thread policy plus a native reader; JS frame timers never own the microphone. */
internal class CompanionWake(private val service: CompanionService, private val session: String) {
  @Volatile var listening = false
    private set
  @Volatile var reason = "off"
    private set
  @Volatile var enabled = false
    private set
  private val policy = WakePolicy { SystemClock.elapsedRealtime() }
  /** The person asked for the phrase; with no bundled model the truthful reason is model_missing, not off. */
  @Volatile private var requested = false
  private var closed = false
  private val main = CompanionBridge.main
  private val local = LocalWake(service, { service.captureEpoch }, {
    policy.canDetect() && service.mayCapture(session, service.captureEpoch)
  }, { live, why -> main.post { report(live, why) } },
    { carried -> main.post { if (!closed && policy.canDetect()) service.wakeDetected(session, carried) else carried?.fill(0) } },
    { epoch, revoked -> CompanionCaptureAuthority.acquireDetector(session, epoch, revoked) })
  val available get() = local.available
  private val poll = object : Runnable {
    override fun run() {
      if (closed) return
      local.reconcile()
      if (enabled) main.postDelayed(this, 1000)
    }
  }
  /** Main thread. Status and notification follow the reader's real state; never a promise of listening. */
  private fun report(live: Boolean, why: String) {
    val truthful = if (requested && !available) "model_missing" else why
    if (closed || (listening == live && reason == truthful)) return
    listening = live; reason = truthful
    CompanionBridge.publish(CompanionBridge.status(service) + ("action" to "wake_state"))
    service.refreshNotification()
  }
  fun configure(value: Boolean) {
    if (closed) return
    requested = value
    enabled = value && available
    policy.enable(enabled)
    if (!available) { listening = false; reason = if (value) "model_missing" else "off" }
    local.enable(enabled)
    main.removeCallbacks(poll)
    if (enabled) main.post(poll)
  }
  fun phase(value: String) { policy.phase(value); local.reconcile() }
  fun prepareTurn(epoch: Long) { policy.prepare(epoch) { local.pauseAndAwait() } }
  fun releaseTurn(epoch: Long) { policy.finish(epoch); local.afterTurn() }
  fun close() {
    closed = true; enabled = false; listening = false; reason = "off"
    policy.close()
    main.removeCallbacks(poll); local.close()
  }
}
