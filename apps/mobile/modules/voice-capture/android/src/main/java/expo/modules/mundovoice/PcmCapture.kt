package expo.modules.mundovoice

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.sqrt

/** PCM16LE mono16kHz en RAM; nunca crea archivos. Un dueño y máximo15 segundos. */
class PcmCapture(private val emit: (Map<String, Any>) -> Unit, private val onRetired: (String) -> Unit = {}) {
  private class Turn(val id: String, val recorder: AudioRecord, val authorized: () -> Boolean) {
    /** La voz más fuerte de lo que traía el turno (100 ms a la vez), para que el dictado sepa que ya oyó algo. */
    var carriedRms = 0.0
    val live = AtomicBoolean(true)
    val released = AtomicBoolean(false)
    val pcm = ByteArray(480000)
    lateinit var thread: Thread
    var bytes = 0
    @Volatile var stopReason: String? = null
  }
  private val lock = Any()
  private companion object {
    /** Lo traído nunca pasa de 8 s: el turno conserva tiempo para seguir dentro de sus 15 s. */
    const val CARRY_LIMIT = 256000
    fun loudest(pcm: ByteArray, size: Int): Double {
      var best = 0.0
      var at = 0
      while (at + 1 < size) {
        val end = minOf(size, at + 3200)
        var energy = 0.0; var count = 0
        while (at + 1 < end) { val value = (pcm[at].toInt() and 0xff) or (pcm[at + 1].toInt() shl 8); energy += value.toDouble() * value; count++; at += 2 }
        if (count > 0) best = maxOf(best, sqrt(energy / count) / 32768)
        at = end
      }
      return best
    }
  }
  private val main = Handler(Looper.getMainLooper())
  @Volatile private var current: Turn? = null
  fun isReading(id: String?): Boolean = current?.takeIf { id == null || it.id == id }?.released?.get() == false

  @SuppressLint("MissingPermission") // El módulo comprueba RECORD_AUDIO antes de llamar.
  /** [carried]: lo dicho con «hola» antes de este turno (PCM16LE); se copia al inicio y el llamador lo borra. */
  fun start(id: String, carried: ByteArray? = null, authorized: () -> Boolean = { true }) = synchronized(lock) {
    check(current == null) { "capture-busy" }
    check(authorized()) { "capture-owner-required" }
    val minimum = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    check(minimum > 0) { "capture-unavailable" }
    val recorder = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000,
      AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(minimum * 2, 6400))
    if (recorder.state != AudioRecord.STATE_INITIALIZED) { recorder.release(); error("capture-unavailable") }
    try { recorder.startRecording() } catch (_: Exception) { recorder.release(); error("capture-unavailable") }
    if (recorder.recordingState != AudioRecord.RECORDSTATE_RECORDING) { recorder.release(); error("capture-unavailable") }
    val turn = Turn(id, recorder, authorized)
    if (carried != null) {
      val keep = minOf(carried.size, CARRY_LIMIT) and 1.inv()
      carried.copyInto(turn.pcm, 0, 0, keep); turn.bytes = keep
      turn.carriedRms = loudest(carried, keep)
    }
    current = turn
    turn.thread = Thread({ read(turn) }, "MundoAzulPcm").apply { isDaemon = true; start() }
  }

  private fun read(turn: Turn) {
    val samples = ShortArray(3200)
    val started = SystemClock.elapsedRealtime()
    var reason = "limit"
    try {
      if (turn.bytes > 0 && current === turn && turn.live.get()) emit(mapOf("id" to turn.id, "active" to true, "bytes" to turn.bytes, "rms" to turn.carriedRms))
      while (turn.live.get() && SystemClock.elapsedRealtime() - started < 15000) {
        if (!turn.authorized()) { reason = "capture-revoked"; break }
        val count = turn.recorder.read(samples, 0, samples.size)
        if (!turn.authorized()) { reason = "capture-revoked"; break }
        if (count <= 0) { reason = "capture-unavailable"; break }
        var energy = 0.0
        val bytes = ByteArray(count * 2)
        for (i in 0 until count) {
          val value = samples[i].toInt()
          bytes[i * 2] = value.toByte(); bytes[i * 2 + 1] = (value shr 8).toByte()
          energy += value.toDouble() * value
        }
        val total = synchronized(turn) {
          if (!turn.live.get()) return@synchronized turn.bytes
          val keep = minOf(bytes.size, 480000 - turn.bytes)
          bytes.copyInto(turn.pcm, turn.bytes, 0, keep); turn.bytes += keep; turn.bytes
        }
        if (current === turn && turn.live.get()) emit(mapOf("id" to turn.id, "active" to true,
          "bytes" to total, "rms" to sqrt(energy / count) / 32768))
        if (total >= 480000) break
      }
    } catch (_: Exception) { reason = "capture-unavailable" }
    finally {
      turn.live.set(false)
      try { turn.recorder.stop() } catch (_: Exception) { }
      turn.released.set(runCatching { turn.recorder.release() }.isSuccess)
      if (current === turn) {
        emit(mapOf("id" to turn.id, "active" to false, "bytes" to turn.bytes, "rms" to 0, "reason" to (turn.stopReason ?: reason)))
        // Si JS muere antes de retirar el resultado, no retener audio indefinidamente.
        main.postDelayed({ if (current === turn) cancel(turn.id) }, 5000)
      }
    }
  }

  fun snapshot(id: String): Map<String, Any> {
    val turn = current?.takeIf { it.id == id } ?: error("capture-stale")
    return synchronized(turn) { mapOf("audio" to Base64.encodeToString(turn.pcm, 0, turn.bytes, Base64.NO_WRAP), "bytes" to turn.bytes) }
  }

  fun stop(id: String): Map<String, Any> {
    val turn = current?.takeIf { it.id == id } ?: error("capture-stale")
    halt(turn, "stopped")
    synchronized(lock) {
      check(current === turn) { "capture-stale" }
      val result = snapshot(id)
      current = null
      synchronized(turn) { turn.pcm.fill(0); turn.bytes = 0 }
      onRetired(turn.id)
      return result
    }
  }

  fun cancel(id: String) {
    val turn = synchronized(lock) {
      current?.takeIf { it.id == id }
    } ?: return
    halt(turn, "cancelled")
    val retired = synchronized(lock) { if (current === turn) { current = null; true } else false }
    synchronized(turn) { turn.pcm.fill(0); turn.bytes = 0 }
    if (retired) onRetired(turn.id)
  }
  fun cancelAll() { current?.let { runCatching { cancel(it.id) } } }

  private fun halt(turn: Turn, reason: String) {
    turn.stopReason = reason
    turn.live.set(false)
    try { turn.recorder.stop() } catch (_: Exception) { }
    if (turn.thread !== Thread.currentThread()) turn.thread.join(1000)
    check(!turn.thread.isAlive || turn.thread === Thread.currentThread()) { "capture-stopping" }
    check(turn.released.get()) { "capture-stopping" }
  }
}
