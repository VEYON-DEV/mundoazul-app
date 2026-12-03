package expo.modules.mundocompanion

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** One bounded native reader. Recognition consumes PCM in RAM; no transcript/audio is retained. */
internal class LocalWake(
  private val context: Context,
  private val epoch: () -> Long,
  private val allowed: () -> Boolean,
  private val changed: (Boolean, String) -> Unit,
  /** With what was said after the wake word (PCM16LE, RAM only), or null when only the wake word was said. */
  private val detected: (ByteArray?) -> Unit,
  /** The detector's microphone grant for [epoch]; revoking it must stop the reader (see [pauseAndAwait]). */
  private val grantFor: (Long, () -> Unit) -> AutoCloseable,
) {
  private class Reader(val epoch: Long) {
    val live = AtomicBoolean(true)
    val ended = CountDownLatch(1)
    @Volatile var released = false
    @Volatile var microphoneAcquired = false
    @Volatile var recorder: AudioRecord? = null
  }
  private val executor = Executors.newSingleThreadExecutor { Thread(it, "MundoAzulWake").apply { isDaemon = true } }
  @Volatile private var closed = false
  @Volatile private var wanted = false
  @Volatile private var reader: Reader? = null
  @Volatile private var failure: String? = null
  private var model: Model? = null // Used and released only by the single executor.
  @Volatile private var cooldownUntil = 0L
  @Volatile private var retryAt = 0L
  private var failures = 0
  val available get() = WakeModel.available(context)

  @Synchronized fun enable(value: Boolean) {
    wanted = value
    if (!value) {
      pause()
      if (!closed) executor.execute { if (!wanted) { model?.close(); model = null } }
    } else { failure = null; failures = 0; retryAt = 0; reconcile() }
  }
  @Synchronized fun reconcile() {
    if (closed || !wanted || !allowed()) { pause(); return }
    if (reader != null || failure != null && (failures >= 3 || SystemClock.elapsedRealtime() < retryAt)) return
    failure = null
    if (SystemClock.elapsedRealtime() < cooldownUntil) return
    val next = Reader(epoch())
    reader = next
    changed(false, "preparing")
    executor.execute { listen(next) }
  }
  /** Call off the main thread before a TURN grant. A failed release never admits another recorder. */
  fun pauseAndAwait() {
    val previous = halt()
    check(previous == null || !previous.microphoneAcquired || previous.ended.await(1, TimeUnit.SECONDS) && previous.released) { "capture-stopping" }
  }
  fun pause() { halt() }
  @Synchronized private fun halt(): Reader? {
    val previous = reader
    previous?.live?.set(false)
    runCatching { previous?.recorder?.stop() }
    changed(false, if (closed || !wanted) "off" else "paused")
    return previous
  }
  fun afterTurn() { cooldownUntil = SystemClock.elapsedRealtime() + 1000 }
  fun close() {
    closed = true; wanted = false; pause()
    executor.execute { model?.close(); model = null }
    executor.shutdown()
  }
  private fun owns(value: Reader) = !closed && wanted && reader === value && value.live.get() && value.epoch == epoch() && allowed()

  @SuppressLint("MissingPermission") // The running microphone FGS, lease and grant validate permission.
  private fun listen(value: Reader) {
    var grant: AutoCloseable? = null
    var recognizer: Recognizer? = null
    var wake = false
    val carry = WakeCarry()
    var carried: ByteArray? = null
    try {
      if (!owns(value)) return
      val loaded = model ?: WakeModel.load(context).also { model = it }
      if (!owns(value)) return
      recognizer = Recognizer(loaded, 16000f, JSONArray(WakePhrase.grammar + "[unk]").toString()).apply { setWords(true) }
      synchronized(this) {
        if (!owns(value)) return
        grant = grantFor(value.epoch) { pauseAndAwait() }
        value.microphoneAcquired = true
      }
      if (!owns(value)) return
      val minimum = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
      check(minimum > 0)
      val recorder = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000, AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT, maxOf(minimum * 2, 6400))
      value.recorder = recorder
      check(recorder.state == AudioRecord.STATE_INITIALIZED)
      if (!owns(value)) return
      recorder.startRecording()
      check(recorder.recordingState == AudioRecord.RECORDSTATE_RECORDING)
      changed(true, "ready")
      failures = 0 // A reader that started again is healthy: an old failure never keeps it off for good.
      val samples = ShortArray(1600)
      while (owns(value)) {
        val count = recorder.read(samples, 0, samples.size)
        if (!owns(value)) break
        check(count > 0) { "wake-mic-unavailable" }
        carry.add(samples, count)
        if (recognizer.acceptWaveForm(samples, count)) {
          val result = JSONObject(recognizer.result)
          val entries = result.optJSONArray("result") ?: JSONArray()
          val words = (0 until entries.length()).map { i -> entries.getJSONObject(i).let {
            WakePhrase.Word(it.optString("word"), it.optDouble("conf", 0.0), it.optDouble("start", Double.NaN), it.optDouble("end", Double.NaN)) } }
          val text = result.optString("text")
          if (WakePhrase.matches(text, words)) {
            carried = carry.take(words.first().start, WakePhrase.wakeEnd(text, words))
            wake = true; value.live.set(false); break
          }
          carry.reset()
        }
        samples.fill(0)
      }
      samples.fill(0)
    } catch (error: Exception) {
      if (owns(value) && error.message == "capture-busy") {
        cooldownUntil = SystemClock.elapsedRealtime() + 1000
        changed(false, "paused")
      } else if (owns(value)) {
        failures += 1; retryAt = SystemClock.elapsedRealtime() + minOf(30000, failures * 5000)
        failure = "unavailable"; changed(false, "unavailable")
      }
    } finally {
      carry.reset()
      value.live.set(false)
      runCatching { value.recorder?.stop() }
      value.released = runCatching { value.recorder?.release() }.isSuccess
      if (value.released) value.recorder = null
      runCatching { recognizer?.close() }
      if (value.released) grant?.close() // Physical recorder released before another authority can be admitted.
      synchronized(this) { if (reader === value && value.released) reader = null }
      value.ended.countDown()
      if (wake && value.released && !closed && wanted && value.epoch == epoch() && allowed()) {
        cooldownUntil = SystemClock.elapsedRealtime() + 2000
        detected(carried)
      } else {
        carried?.fill(0)
        if (!closed && failure == null) changed(false, "paused")
      }
    }
  }
}
