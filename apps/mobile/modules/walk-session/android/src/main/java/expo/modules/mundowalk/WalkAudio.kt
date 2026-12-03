package expo.modules.mundowalk

import android.content.Context
import android.media.*
import android.os.PowerManager

/** Two local players: a continuous low music bed and one bounded guide queue. */
class WalkAudio(private val context: Context, private val store: WalkStore) {
  private var music: MediaPlayer? = null
  private var guide: MediaPlayer? = null
  private val queue = ArrayDeque<String>()
  private val manager = context.getSystemService(AudioManager::class.java)
  private val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
  private var focus = true
  private var focusDuck = false
  private var duck = "none"
  private var walking = false
  private var musicEnabled = true
  private var speechEnabled = true
  private var rate = 1f
  private var finished: (() -> Unit)? = null
  val announcing get() = guide != null || queue.isNotEmpty()
  private val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(attrs)
    .setOnAudioFocusChangeListener { change ->
      focus = change == AudioManager.AUDIOFOCUS_GAIN || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK
      focusDuck = change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK
      if (!focus) { music?.pause(); clearGuide() } else updateMusic()
    }.build()

  fun load(state: WalkState) {
    rate = state.json.getDouble("rate").toFloat()
    musicEnabled = state.json.optBoolean("musicEnabled", true)
    speechEnabled = state.json.optBoolean("speechEnabled", true)
    focus = manager.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    val path = store.localFile(state.json.getString("music")) ?: return
    music = MediaPlayer().also { p ->
      p.setAudioAttributes(attrs)
      p.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK)
      p.setDataSource(path); p.isLooping = true
      p.setOnPreparedListener { if (music === it) updateMusic() }
      p.setOnErrorListener { player, _, _ -> if (music === player) { music = null; player.release() }; true }
      p.prepareAsync()
    }
  }
  fun policy(state: WalkState, externalDuck: String = duck) {
    walking = state.status == "caminando"
    musicEnabled = state.json.optBoolean("musicEnabled", true)
    speechEnabled = state.json.optBoolean("speechEnabled", true)
    duck = externalDuck
    if (duck == "capture" || !speechEnabled) clearGuide()
    updateMusic()
  }
  private fun updateMusic() {
    val volume = if (!walking || !musicEnabled || duck == "capture") 0f
      else if (guide != null || duck == "speech" || focusDuck) 0.05f else 0.08f
    music?.let { p ->
      try { p.setVolume(volume, volume); if (focus && walking) p.start() else p.pause() }
      catch (_: IllegalStateException) { /* prepareAsync has not completed yet. */ }
    }
  }
  fun cue(state: WalkState, key: String, onDone: (() -> Unit)? = null) {
    clearGuide()
    if (!speechEnabled || !focus || duck == "capture") { onDone?.invoke(); return }
    state.json.getJSONObject("cues").optJSONArray(key)?.let { list ->
      for (i in 0 until list.length()) store.localFile(list.getString(i))?.let { queue.add(it) }
    }
    finished = onDone
    next()
  }
  private fun next() {
    if (queue.isEmpty()) {
      val done = finished; finished = null; updateMusic(); done?.invoke(); return
    }
    val path = queue.removeFirst()
    val p = MediaPlayer(); guide = p; updateMusic()
    try {
      p.setAudioAttributes(attrs); p.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK)
      p.setDataSource(path)
      p.setOnPreparedListener {
        if (guide === it) { it.playbackParams = it.playbackParams.setSpeed(rate); it.start() }
      }
      p.setOnCompletionListener { if (guide === it) { guide = null; it.release(); next() } }
      p.setOnErrorListener { player, _, _ ->
        if (guide === player) { guide = null; player.release(); next() }; true
      }
      p.prepareAsync()
    } catch (_: Exception) { if (guide === p) { guide = null; p.release(); next() } }
  }
  private fun clearGuide() { queue.clear(); finished = null; guide?.release(); guide = null }
  fun close() { clearGuide(); music?.release(); music = null; manager.abandonAudioFocusRequest(request) }
}
