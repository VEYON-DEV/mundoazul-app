package expo.modules.mundocompanion

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.*
import android.net.Uri
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.common.LifecycleState
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import java.lang.ref.WeakReference

class CompanionService : Service() {
  @Volatile var sessionId: String? = null
    private set
  @Volatile private var lease: CompanionLease? = null
  @Volatile var captureReady = false
    private set
  @Volatile var captureEpoch: Long = 0
    private set
  private var head: CompanionHead? = null
  internal val headRevision get() = head?.contentRevision
  private var react: WeakReference<ReactContext>? = null
  private var taskId: Int? = null
  private var overlay: CompanionOverlay? = null
  private var receiverRegistered = false
  private var stopAction: PendingIntent? = null
  private var outsideApp = false
  @Volatile private var hidden = false
  @Volatile internal var wake: CompanionWake? = null
    private set
  internal val isHidden get() = hidden
  /** The person turned the screen guide off for this session. Otherwise it is on whenever Android allows it. */
  @Volatile private var screenDeclined = false
  /**
   * Screen guidance is on by default: enabling «Guía de MundoAzul» in Android settings is the consent, and a
   * screenshot is still only taken when the person talks to the companion. Off while the head is unavailable.
   */
  internal val screenAccess get() = sessionId != null && captureReady && !screenDeclined && CompanionObservationService.active != null
  /** The person turned «Guía en la pantalla» off in MundoAzul (not Android): the companion says where to turn it on. */
  internal val screenTurnedOff get() = screenDeclined
  internal fun configureScreen(id: String, enabled: Boolean) {
    if (sessionId != id) return
    screenDeclined = !enabled
    if (!screenAccess) CompanionObservationService.active?.clear("permission")
    CompanionBridge.publish(CompanionBridge.status(this))
  }
  private var presentation = CompanionPresentation("idle", "Tócame para pedir ayuda.", false)
  private val main get() = CompanionBridge.main
  private val screenOff = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) { finish("screen_locked") }
  }
  private val watchdog = object : Runnable {
    override fun run() {
      if (!permitted() || lease?.valid(SystemClock.elapsedRealtime()) != true || react?.get()?.hasActiveReactInstance() != true) {
        finish("session_expired")
      } else {
        // Native events keep the JS lease independent of background frame timers.
        CompanionBridge.publish(CompanionBridge.status(this@CompanionService) + ("action" to "pulse"))
        main.postDelayed(this, 5000)
      }
    }
  }

  override fun onBind(intent: Intent?) = null
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val id = intent?.getStringExtra("sessionId")
    if (intent?.action == "stop") {
      if (id == sessionId) finish("stopped")
      return START_NOT_STICKY
    }
    if (intent?.action == "show") {
      if (id == sessionId) { hidden = false; present(presentation); refreshNotification() }
      return START_NOT_STICKY
    }
    if (sessionId != null) return START_NOT_STICKY
    val start = CompanionBridge.pending?.takeIf { it.sessionId == id }
    try {
      // Fulfil Android's foreground-start obligation even after cancellation.
      // No microphone type/capture until the account lease and permissions pass.
      startNotification(id ?: "cancelled", microphone = false)
      if (start == null) {
        stopAction?.cancel()
        stopAction = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf(startId) // Never stop a newer start intent queued behind this one.
        return START_NOT_STICKY
      }
      CompanionBridge.pending = null
      val runtime = start.react.get()
      check(runtime?.hasActiveReactInstance() == true && permitted())
      sessionId = start.sessionId
      lease = CompanionLease(start.sessionId, SystemClock.elapsedRealtime())
      react = start.react
      startNotification(start.sessionId, microphone = true)
      head = start.head
      captureReady = true
      hidden = false
      wake = CompanionWake(this, start.sessionId)
      overlay = CompanionOverlay(this, start.portraits, { action ->
        when (action) {
          "stop" -> finish("stopped")
          "hide" -> hideCompanion()
          "return" -> {
            try {
              packageManager.getLaunchIntentForPackage(packageName)?.let {
                startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
              }
            } finally { finish("returned") }
          }
          "head_unavailable" -> headUnavailable()
          "listen" -> if (captureReady) {
            // A second tap finishes an existing capture; it must retain that turn's authority.
            if (!CompanionCaptureAuthority.isAllowed(start.sessionId, captureEpoch)) retireCaptureIntent()
            if (!CompanionBridge.publish(CompanionBridge.status(this) + ("action" to "listen"))) finish("runtime_closed")
          }
          "hold_start", "hold_end", "hold_cancel" -> if (captureReady) {
            if (action == "hold_start" || action == "hold_cancel") retireCaptureIntent()
            if (!CompanionBridge.publish(CompanionBridge.status(this) + ("action" to action))) finish("runtime_closed")
          }
        }
      }, head3d = start.head?.packet)
      check(overlay!!.update(CompanionPresentation("idle", "", false)))
      // A headless JS task may query status as soon as startTask invokes it.
      CompanionBridge.service = this
      outsideApp = runtime.lifecycleState != LifecycleState.RESUMED
      present(presentation)
      check(sessionId != null)
      taskId = HeadlessJsTaskContext.getInstance(runtime!!).startTask(HeadlessJsTaskConfig(
        "MundoAzulCompanion", Arguments.createMap().apply { putString("sessionId", start.sessionId) }, 0, true))
      if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF), Context.RECEIVER_NOT_EXPORTED)
      else registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF))
      receiverRegistered = true
      main.postDelayed(watchdog, 5000)
      val state = CompanionBridge.status(this)
      start.promise.resolve(state)
      if (!CompanionBridge.publish(state)) finish("runtime_closed")
    } catch (_: Exception) {
      if (CompanionBridge.pending === start) CompanionBridge.pending = null
      start?.promise?.reject("COMPANION_START_FAILED", "No pude iniciar el acompañamiento. Vuelve a intentarlo desde MundoAzul.", null)
      finish("start_failed")
    }
    return START_NOT_STICKY
  }

  private fun permitted() = Settings.canDrawOverlays(this) &&
    checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED &&
    (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
    !(getSystemService(KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked

  fun renew(id: String): Boolean = lease?.renew(id, SystemClock.elapsedRealtime()) == true
  internal fun prepareTurn(id: String, epoch: Long) {
    check(mayCapture(id, epoch)) { "capture-owner-required" }
    wake?.prepareTurn(epoch)
    check(mayCapture(id, epoch)) { "capture-owner-required" }
  }
  internal fun releaseTurn(id: String, epoch: Long) {
    if (sessionId == id) wake?.releaseTurn(epoch)
  }
  internal fun configureWake(id: String, value: Boolean) {
    if (sessionId != id) return
    wake?.configure(value)
    refreshNotification()
    CompanionBridge.publish(CompanionBridge.status(this))
  }
  internal fun wakeDetected(id: String, carried: ByteArray? = null) {
    if (sessionId != id || !captureReady || !permitted()) { carried?.fill(0); return }
    hidden = false
    retireCaptureIntent()
    // What was said with «hola» goes only to the turn this wake opens (same session and new epoch).
    if (carried != null) CompanionCaptureAuthority.carry(id, captureEpoch, carried)
    present(presentation)
    refreshNotification()
    if (!CompanionBridge.publish(CompanionBridge.status(this) + ("action" to "wake"))) finish("runtime_closed")
  }
  internal fun hideCompanion() {
    CompanionObservationService.active?.clear("hidden")
    hidden = true
    retireCaptureIntent()
    presentation = CompanionPresentation("idle", "", false)
    present(presentation)
    refreshNotification()
    CompanionBridge.publish(CompanionBridge.status(this) + ("action" to "hidden"))
  }
  private fun retireCaptureIntent() {
    captureEpoch += 1
    sessionId?.let { CompanionCaptureAuthority.revoke(it) }
  }
  fun mayCapture(id: String, epoch: Long): Boolean = sessionId == id && captureEpoch == epoch && captureReady && permitted() &&
    lease?.valid(SystemClock.elapsedRealtime()) == true && react?.get()?.hasActiveReactInstance() == true
  internal fun replaceHead(expectedRevision: String, next: CompanionHead): Boolean {
    val previous = head ?: return false
    if (!captureReady || previous.contentRevision != expectedRevision) return false
    if (previous.sameContent(next)) return true
    if (overlay?.setHead(next.packet) != true) return false
    head = next
    CompanionBridge.publish(CompanionBridge.status(this))
    return true // Accepted by the view, not proof that a GPU frame was rendered.
  }
  private fun headUnavailable() {
    if (!captureReady) return
    captureReady = false
    CompanionObservationService.active?.clear("stopped")
    retireCaptureIntent()
    val id = sessionId ?: return
    CompanionCaptureAuthority.revoke(id)
    // Dropping the microphone type is the one real type change; if Android refuses it, end instead of keeping it.
    try { startNotification(id, microphone = false) } catch (_: Exception) { finish("head_unavailable"); return }
    if (!CompanionBridge.publish(CompanionBridge.status(this, "head_unavailable") + ("action" to "head_unavailable"))) finish("runtime_closed")
  }
  fun setOutsideApp(outside: Boolean) {
    outsideApp = outside
    present(presentation)
  }
  /** Main thread. Where our own windows are on screen, so a requested screenshot covers them without hiding them. */
  internal fun overlayAreas(): List<ScreenRect> = overlay?.screenAreas().orEmpty()
  fun present(value: CompanionPresentation) {
    presentation = value.copy(visible = outsideApp && !hidden)
    wake?.phase(value.phase)
    if (!permitted() || overlay?.update(presentation) != true) finish("overlay_unavailable")
  }

  fun finish(reason: String) {
    val old = sessionId
    retireCaptureIntent()
    sessionId = null
    captureReady = false
    screenDeclined = false
    CompanionObservationService.active?.clear("stopped")
    wake?.close()
    wake = null
    head = null
    old?.let { CompanionCaptureAuthority.revoke(it) }
    lease?.close()
    lease = null
    main.removeCallbacks(watchdog)
    overlay?.dismiss()
    overlay = null
    stopAction?.cancel()
    stopAction = null
    if (receiverRegistered) { unregisterReceiver(screenOff); receiverRegistered = false }
    taskId?.let { id -> react?.get()?.let { HeadlessJsTaskContext.getInstance(it).finishTask(id) } }
    taskId = null
    react = null
    if (CompanionBridge.service === this) CompanionBridge.service = null
    if (old != null) CompanionBridge.publish(CompanionBridge.status(this, reason, old))
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onTaskRemoved(rootIntent: Intent?) { finish("task_removed") }
  override fun onDestroy() { finish("service_closed"); super.onDestroy() }

  /**
   * Same foreground notification with the current wording, through NotificationManager: never
   * startForeground again, so no new foreground type or capture authority.
   */
  internal fun refreshNotification() {
    val id = sessionId ?: return
    runCatching { getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification(id, captureReady)) }
  }

  private fun startNotification(id: String, microphone: Boolean) {
    val built = notification(id, microphone)
    val types = if (Build.VERSION.SDK_INT >= 30 && microphone) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
      else ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
    if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, built, types)
    else startForeground(NOTIFICATION_ID, built)
  }

  private fun notification(id: String, microphone: Boolean): Notification {
    val notifications = getSystemService(NotificationManager::class.java)
    notifications.createNotificationChannel(NotificationChannel("companion", "Compañero de MundoAzul", NotificationManager.IMPORTANCE_LOW))
    stopAction?.cancel()
    val stop = PendingIntent.getService(this, 2,
      Intent(this, CompanionService::class.java).setAction("stop").setData(Uri.parse("mundoazul://companion/$id/stop")).putExtra("sessionId", id),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    stopAction = stop
    val open = PendingIntent.getActivity(this, 1, packageManager.getLaunchIntentForPackage(packageName)!!,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val phrase = wake?.let { if (it.enabled || it.reason == "model_missing") it.reason else null }
    val title = CompanionNotificationCopy.title(microphone, hidden, headLost = sessionId != null && !captureReady)
    val text = CompanionNotificationCopy.text(microphone, hidden, listening = wake?.let { it.enabled && it.listening } == true, phrase)
    val builder = Notification.Builder(this, "companion")
      .setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle(title).setContentText(text)
      .setStyle(Notification.BigTextStyle().bigText(text))
      .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_SERVICE)
      .addAction(Notification.Action.Builder(null, "Detener", stop).build())
    if (hidden) {
      val show = PendingIntent.getService(this, 3, Intent(this, CompanionService::class.java).setAction("show")
        .setData(Uri.parse("mundoazul://companion/$id/show")).putExtra("sessionId", id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      builder.addAction(Notification.Action.Builder(null, "Mostrar", show).build())
    }
    if (Build.VERSION.SDK_INT >= 31) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    return builder.build()
  }

  private companion object { const val NOTIFICATION_ID = 7021 }
}
