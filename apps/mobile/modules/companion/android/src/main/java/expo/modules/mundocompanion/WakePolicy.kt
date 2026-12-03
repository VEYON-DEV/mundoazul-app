package expo.modules.mundocompanion

/**
 * Session policy only. Physical ownership stays in CaptureGrantRegistry until release. [callable]: the phases in
 * which the wake word may call; the companion also allows talking and error, the app only idle (see [AppWake]).
 */
internal class WakePolicy(private val callable: Set<String> = COMPANION, private val now: () -> Long) {
  @Volatile var enabled = false
    private set
  @Volatile private var phase = "idle"
  @Volatile private var pendingEpoch: Long? = null
  @Volatile private var closed = false
  @Volatile private var cooldownUntil = 0L
  fun enable(value: Boolean) { if (!closed) enabled = value }
  fun phase(value: String) { phase = value }
  /**
   * También mientras el personaje habla (la rutina cuenta en voz alta): «hola» lo interrumpe y te escucha. Y con
   * un aviso de error a la vista («No te escuché»): ese aviso no se cierra solo y antes dejaba sordo el «hola».
   */
  fun canDetect() = !closed && enabled && phase in callable && pendingEpoch == null && now() >= cooldownUntil
  companion object {
    val COMPANION = setOf("idle", "talking", "error")
    /** Dentro de la app solo en calma: mientras tu personaje habla, su propia voz no lo llama. */
    val APP = setOf("idle")
  }
  fun prepare(epoch: Long, releaseDetector: () -> Unit) {
    check(!closed) { "capture-owner-required" }
    pendingEpoch = epoch
    try { releaseDetector() }
    catch (error: Exception) { finish(epoch); throw error }
  }
  fun finish(epoch: Long) {
    if (pendingEpoch == epoch) { pendingEpoch = null; cooldownUntil = now() + 1000 }
  }
  fun close() { closed = true; enabled = false; pendingEpoch = null }
}
