package expo.modules.mundocompanion

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.SystemClock
import java.util.concurrent.atomic.AtomicInteger

/**
 * «hola», «oye» o «hey» dentro de MundoAzul con Acompañarme apagado (en la rutina, Mi prueba física, las islas o
 * Mi casa). El mismo lector local que el acompañante, sin internet: la misma frase ([WakePhrase]), política
 * ([WakePolicy.APP]: solo en calma, así la voz de tu personaje no lo llama) y frase traída ([WakeCarry]), para
 * que «hola, descansar» de un tirón llegue entero al turno. Solo con la app delante, el permiso del micrófono
 * y la preferencia encendida; suelta el micrófono a cualquier turno (dictado) y vuelve cuando termina.
 * Acompañarme tiene su propio lector: con él encendido, este se apaga. Nada se guarda ni sale del celular.
 */
internal class AppWake(private val context: Context, private val publish: (Map<String, Any?>) -> Unit) {
  companion object {
    @Volatile internal var current: AppWake? = null
    private const val OWNER = "app-wake"
    /** Un turno necesita el micrófono: el lector lo suelta (espera hasta 1 s) y no vuelve hasta [microphoneFree]. */
    fun yieldMicrophone() { current?.yieldNow() }
    fun microphoneFree() { current?.freed() }
    /** Acompañarme empieza a escuchar: este lector nunca le quita el micrófono. */
    fun stopForCompanion() { current?.let { runCatching { it.local.pauseAndAwait() } } }
  }
  private val main = CompanionBridge.main
  private val policy = WakePolicy(WakePolicy.APP) { SystemClock.elapsedRealtime() }
  private val turns = AtomicInteger(0)
  /** Sube con cada llamado: el turno que abre lo devuelve para recibir lo dicho con «hola» (solo ese). */
  @Volatile var wakes = 0L
    private set
  @Volatile private var listening = false
  @Volatile private var reason = "off"
  @Volatile private var requested = false
  @Volatile private var front = false
  @Volatile private var closed = false
  private val local: LocalWake = LocalWake(context, { wakes }, { allowed() }, { live, why -> main.post { report(live, why) } },
    { carried -> main.post { detected(carried) } }, { _, revoked -> CompanionCaptureAuthority.acquireAppDetector(OWNER, revoked) })
  private val available get() = local.available
  private val poll = object : Runnable {
    override fun run() {
      if (closed) return
      local.reconcile()
      if (policy.enabled) main.postDelayed(this, 1000)
    }
  }

  private fun allowed() = !closed && front && policy.canDetect() && turns.get() == 0 && CompanionBridge.service == null &&
    context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

  fun state(): Map<String, Any?> = mapOf("supported" to available, "enabled" to policy.enabled, "listening" to listening,
    "reason" to reason, "wake" to wakes)

  /** Main thread. [enabled]: preferencia, permiso y app activa según JS; [phase]: "idle" o lo que esté pasando. */
  fun configure(enabled: Boolean, phase: String) {
    if (closed) return
    requested = enabled
    policy.phase(phase)
    if (!available) { listening = false; reason = if (enabled) "model_missing" else "off" }
    val on = enabled && available
    if (on == policy.enabled) { local.reconcile(); return }
    policy.enable(on)
    local.enable(on)
    main.removeCallbacks(poll)
    if (on) main.post(poll)
  }
  /** Main thread: la app quedó delante o detrás (detrás nunca escucha). */
  fun front(value: Boolean) {
    front = value
    local.reconcile()
  }
  fun close() {
    closed = true; listening = false; reason = "off"
    policy.close()
    main.removeCallbacks(poll)
    local.close()
  }

  private fun yieldNow() {
    turns.incrementAndGet()
    try { local.pauseAndAwait() } catch (error: Exception) { freed(); throw error }
  }
  private fun freed() {
    if (turns.decrementAndGet() > 0) return
    turns.set(0)
    local.afterTurn()
    main.post { local.reconcile() }
  }
  /** Main thread. Status follows the reader's real state; never a promise of listening. */
  private fun report(live: Boolean, why: String) {
    val truthful = if (requested && !available) "model_missing" else why
    if (closed || (listening == live && reason == truthful)) return
    listening = live; reason = truthful
    publish(state() + ("action" to "state"))
  }
  private fun detected(carried: ByteArray?) {
    if (!allowed()) { carried?.fill(0); return }
    wakes += 1
    if (carried != null) CompanionCaptureAuthority.carryApp(wakes, carried)
    publish(state() + ("action" to "wake"))
  }
}
