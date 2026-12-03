package expo.modules.mundowalk

import android.app.*
import android.content.*
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.*
import java.util.Locale

/** User-started playback, no JS/runtime lease, no microphone or camera. */
class WalkService : Service() {
  companion object {
    var current: WalkService? = null
      private set
    const val NOTIFICATION = 7042
  }
  private lateinit var store: WalkStore
  private lateinit var audio: WalkAudio
  private var state: WalkState? = null
  private val main = Handler(Looper.getMainLooper())
  private var started = false
  private val tick = Runnable { advance() }
  private val pauseExpiry = Runnable { command("finish") }
  private val finishDeadline = Runnable { stopPlayback() }

  override fun onCreate() {
    super.onCreate(); store = WalkStore(this); audio = WalkAudio(this, store); current = this
    getSystemService(NotificationManager::class.java).createNotificationChannel(
      NotificationChannel("walk-session", "Caminata con tu personaje", NotificationManager.IMPORTANCE_LOW))
  }
  override fun onBind(intent: Intent?) = null
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (started) {
      if (intent?.getStringExtra("id") == state?.id) command(intent?.action ?: "")
      return if (state?.status == "fin") START_NOT_STICKY else START_STICKY
    }
    state = store.read()
    try {
      val note = notification()
      if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
      else startForeground(NOTIFICATION, note)
      val s = state
      if (s == null || s.status == "fin" || (intent != null && intent.getStringExtra("id") != s.id)) {
        stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(startId); return START_NOT_STICKY
      }
      started = true; audio.load(s); audio.policy(s)
      if (intent?.action == "start") audio.cue(s, "start")
      else if (intent?.action != null) command(intent.action!!)
      advance()
      if (s.status == "pausa") main.postDelayed(pauseExpiry, 30 * 60_000L)
    } catch (_: Exception) {
      state?.let { it.transition("pausa"); store.write(it) }
      stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(startId)
    }
    return if (started && state?.status != "fin") START_STICKY else START_NOT_STICKY
  }
  fun owns(owner: String, id: String) = state?.let { it.owner == owner && it.id == id } == true
  fun snapshot() = state?.snapshot()?.plus("announcing" to audio.announcing)
  fun command(action: String) {
    val s = state ?: return
    when (action) {
      "pause" -> if (s.status == "caminando") { s.transition("pausa"); audio.policy(s); audio.cue(s, "pause") }
      "resume" -> if (s.status == "pausa") { s.transition("caminando"); audio.policy(s); audio.cue(s, "resume") }
      "finish" -> {
        if (s.status != "fin") s.transition("fin")
        store.write(s); main.removeCallbacks(tick); audio.policy(s)
        notifyState()
        if (s.elapsed() >= s.limit) {
          main.postDelayed(finishDeadline, 30_000)
          audio.cue(s, "finish") { stopPlayback() }
        }
        else stopPlayback()
        return
      }
      "discard" -> { store.clear(); stopPlayback(); return }
      else -> return
    }
    store.write(s); notifyState(); advance()
    main.removeCallbacks(pauseExpiry)
    if (s.status == "pausa") main.postDelayed(pauseExpiry, 30 * 60_000L)
  }
  fun policy(music: Boolean, speech: Boolean, duck: String) {
    val s = state ?: return
    s.json.put("musicEnabled", music).put("speechEnabled", speech)
    store.write(s); audio.policy(s, duck)
  }
  fun clearDuck() { state?.let { audio.policy(it, "none") } }
  private fun advance() {
    main.removeCallbacks(tick)
    val s = state ?: return
    if (s.status != "caminando") return
    val elapsed = s.elapsed()
    if (elapsed >= s.limit) { command("finish"); return }
    val minute = s.lap + (elapsed / 60_000).toInt()
    if (minute > s.json.optInt("mark")) {
      s.json.put("mark", minute); store.write(s); audio.cue(s, minute.toString())
    }
    // Notification uses Android's chronometer. No one-second notification redraw.
    main.postDelayed(tick, minOf(60_000 - elapsed % 60_000, s.limit - elapsed))
  }
  private fun notifyState() { getSystemService(NotificationManager::class.java).notify(NOTIFICATION, notification()) }
  private fun notification(): Notification {
    val s = state
    val walking = s?.status == "caminando"
    val millis = (s?.elapsed() ?: 0) + (s?.lap ?: 0) * 60_000L
    val time = String.format(Locale.ROOT, "%d:%02d", millis / 60_000, millis / 1000 % 60)
    val openIntent = packageManager.getLaunchIntentForPackage(packageName)!!
      .setAction(Intent.ACTION_VIEW).setData(Uri.parse("${if (packageName.endsWith(".v2")) "mundoazul-v2" else "mundoazul"}://actividad/caminata"))
      .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val open = PendingIntent.getActivity(this, 7042, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val b = Notification.Builder(this, "walk-session").setSmallIcon(android.R.drawable.ic_media_play)
      .setContentTitle(if (s?.status == "fin") "¡Caminata terminada!" else "Caminata · meta 10 minutos")
      .setContentText(if (walking) "Tu personaje camina contigo" else if (s?.status == "fin") "$time · Toca para guardar tu avance" else "En pausa · $time")
      .setWhen(System.currentTimeMillis() - millis).setShowWhen(walking).setUsesChronometer(walking)
      .setOngoing(s?.status != "fin").setOnlyAlertOnce(true).setContentIntent(open)
      .setCategory(Notification.CATEGORY_TRANSPORT).setVisibility(Notification.VISIBILITY_PUBLIC)
    if (s != null && s.status != "fin") {
      for ((action, title) in listOf((if (walking) "pause" else "resume") to (if (walking) "Pausa" else "Seguir"), "finish" to "Terminar")) {
        val intent = Intent(this, WalkService::class.java).setAction(action)
          .setData(Uri.parse("mundoazul://walk/${s.id}/$action")).putExtra("id", s.id)
        val pending = PendingIntent.getService(this, 7042, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        b.addAction(Notification.Action.Builder(null, title, pending).build())
      }
    }
    if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    return b.build()
  }
  private fun stopPlayback() {
    audio.close()
    stopForeground(if (state?.status == "fin") STOP_FOREGROUND_DETACH else STOP_FOREGROUND_REMOVE)
    stopSelf()
  }
  override fun onDestroy() {
    main.removeCallbacks(tick); main.removeCallbacks(pauseExpiry); main.removeCallbacks(finishDeadline); audio.close()
    if (current === this) current = null
    super.onDestroy()
  }
}
