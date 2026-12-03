package expo.modules.mundocompanion

/** The capture module must acquire a grant from the already running microphone FGS. */
object CompanionCaptureAuthority {
  private val cancellation = java.util.concurrent.Executors.newSingleThreadExecutor { task -> Thread(task, "MundoAzulMicCancellation").apply { isDaemon = true } }
  private val grants = CaptureGrantRegistry({ action -> cancellation.execute { action() } }) { id, epoch ->
    CompanionBridge.service?.mayCapture(id, epoch) == true
  }
  fun acquireForeground(id: String, onRevoked: () -> Unit): AutoCloseable {
    check(CompanionBridge.service == null) { "capture-busy" }
    // The in-app «hola» reader lets go of the microphone first and comes back when this turn ends.
    AppWake.yieldMicrophone()
    val grant = try { grants.acquireForeground(id, onRevoked) } catch (error: Exception) { AppWake.microphoneFree(); throw error }
    val open = java.util.concurrent.atomic.AtomicBoolean(true)
    return AutoCloseable { if (open.getAndSet(false)) { grant.close(); AppWake.microphoneFree() } }
  }
  fun foregroundAllowed(id: String) = CompanionBridge.service == null && grants.validForeground(id)
  fun acquire(sessionId: String, epoch: Long, onRevoked: () -> Unit): AutoCloseable {
    val service = CompanionBridge.service?.takeIf { it.mayCapture(sessionId, epoch) } ?: error("capture-owner-required")
    check(!grants.valid(sessionId, epoch)) { "capture-busy" }
    AppWake.stopForCompanion() // Acompañarme has its own reader; the in-app one never keeps the microphone from it.
    return try {
      service.prepareTurn(sessionId, epoch)
      val grant = grants.acquire(sessionId, epoch, onRevoked = onRevoked)
      AutoCloseable { grant.close(); service.releaseTurn(sessionId, epoch) }
    } catch (error: Exception) { service.releaseTurn(sessionId, epoch); throw error }
  }
  internal fun acquireDetector(sessionId: String, epoch: Long, onRevoked: () -> Unit): AutoCloseable {
    AppWake.stopForCompanion()
    return grants.acquire(sessionId, epoch, CaptureGrantRegistry.Kind.DETECTOR, onRevoked)
  }
  /** The in-app wake reader (MundoAzul in front, Acompañarme off). */
  internal fun acquireAppDetector(owner: String, onRevoked: () -> Unit): AutoCloseable {
    check(CompanionBridge.service == null) { "capture-busy" }
    return grants.acquireAppDetector(owner, onRevoked)
  }
  fun isAllowed(sessionId: String, epoch: Long): Boolean = grants.valid(sessionId, epoch)
  internal fun revoke(sessionId: String) { carried.drop(); grants.revoke(sessionId) }

  private const val CARRY_MS = 5000L
  private val carried = CarriedSpeech(CARRY_MS, { android.os.SystemClock.elapsedRealtime() }) { CompanionBridge.main.postDelayed(it, CARRY_MS) }
  /** What was said with the wake word, for the turn that this wake opened (new epoch); anything else drops it. */
  internal fun carry(sessionId: String, epoch: Long, pcm: ByteArray) = carried.put(sessionId, epoch, pcm)
  /** The companion turn takes it once, right after its own grant; a stale, other or late turn gets null. */
  fun takeCarried(sessionId: String, epoch: Long): ByteArray? = carried.take(sessionId, epoch)

  private val appCarried = CarriedSpeech(CARRY_MS, { android.os.SystemClock.elapsedRealtime() }) { CompanionBridge.main.postDelayed(it, CARRY_MS) }
  /** In the app: what was said with «hola» for the turn opened by that wake ([wake] is its number). */
  internal fun carryApp(wake: Long, pcm: ByteArray) = appCarried.put(APP_WAKE, wake, pcm)
  fun takeAppCarried(wake: Long): ByteArray? = appCarried.take(APP_WAKE, wake)
  /** Any other turn (a tap, the companion) erases it. */
  fun dropAppCarried() = appCarried.drop()
  private const val APP_WAKE = "app-wake"
}
