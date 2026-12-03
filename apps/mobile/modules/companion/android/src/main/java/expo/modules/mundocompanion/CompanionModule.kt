package expo.modules.mundocompanion

import android.Manifest
import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import com.facebook.react.bridge.ReactContext
import com.facebook.react.common.LifecycleState
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class CompanionModule : Module() {
  private val emitter: (Map<String, Any?>) -> Unit = { sendEvent("onCompanionEvent", it) }
  /** The in-app wake reader; main thread only. */
  private var appWake: AppWake? = null
  private fun inFront() = (appContext.reactContext as? ReactContext)?.lifecycleState == LifecycleState.RESUMED
  override fun definition() = ModuleDefinition {
    Name("MundoCompanion")
    Events("onCompanionEvent", "onAppWake")
    OnCreate {
      CompanionBridge.main.post {
        // Retire an older runtime before this module owns its event channel.
        CompanionBridge.pending?.let { CompanionBridge.stopPending(it.sessionId) }
        CompanionBridge.service?.finish("runtime_replaced")
        CompanionBridge.emit = emitter
      }
    }
    OnDestroy {
      CompanionBridge.main.post {
        appWake?.let { wake -> wake.close(); if (AppWake.current === wake) AppWake.current = null }
        appWake = null
        if (CompanionBridge.emit === emitter) {
          CompanionBridge.pending?.let { CompanionBridge.stopPending(it.sessionId) }
          CompanionBridge.service?.finish("runtime_closed")
          CompanionBridge.emit = null
        }
      }
    }
    OnActivityEntersBackground {
      CompanionBridge.main.post { CompanionBridge.service?.setOutsideApp(true); appWake?.front(false) }
    }
    OnActivityEntersForeground {
      CompanionBridge.main.post { CompanionBridge.service?.setOutsideApp(false); appWake?.front(true) }
    }
    /**
     * «hola» dentro de la app (Acompañarme apagado). [enabled]: preferencia, permiso y app activa; [phase]: "idle"
     * en calma, cualquier otra cosa mientras tu personaje habla, escucha o piensa. Devuelve su estado real.
     */
    AsyncFunction("configureAppWake") { enabled: Boolean, phase: String ->
      val context = requireNotNull(appContext.reactContext).applicationContext
      val wake = appWake ?: AppWake(context) { event -> sendEvent("onAppWake", event) }.also { appWake = it; AppWake.current = it }
      wake.front(inFront())
      wake.configure(enabled, phase.take(20))
      wake.state()
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("status") {
      CompanionBridge.status(requireNotNull(appContext.reactContext))
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("openSettings") {
      val activity = appContext.currentActivity ?: return@AsyncFunction null
      activity.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:${activity.packageName}")))
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("start") { sessionId: String, portraits: Map<String, String>, promise: Promise ->
      val react = appContext.reactContext as? ReactContext
      val activity = appContext.currentActivity
      val pictures = listOf("idle", "listening", "thinking", "talking")
      if (Build.VERSION.SDK_INT < 26 || react == null || activity == null || !permitted(activity) || sessionId.length !in 8..120 ||
        pictures.any { portraits[it].isNullOrBlank() || portraits[it]!!.length > 200_000 }) {
        promise.reject("COMPANION_NOT_READY", "Vuelve a MundoAzul y revisa los permisos.", null)
      } else if (CompanionBridge.pending != null || CompanionBridge.service != null) {
        promise.reject("COMPANION_BUSY", "El acompañamiento ya está iniciado.", null)
      } else {
        val start = CompanionStart(sessionId, portraits.filterKeys { it in pictures }, WeakReference(react), promise)
        CompanionBridge.pending = start
        startWhenFocused(start, activity, react)
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("start3d") { sessionId: String, revision: String, encoded: String, promise: Promise ->
      val head = try { CompanionHead.decode(revision, encoded) } catch (_: IllegalArgumentException) {
        promise.reject("COMPANION_HEAD_INVALID", "No pude preparar tu personaje. Vuelve a MundoAzul.", null)
        return@AsyncFunction
      }
      val react = appContext.reactContext as? ReactContext
      val activity = appContext.currentActivity
      if (Build.VERSION.SDK_INT < 26 || react == null || activity == null || !permitted(activity) || sessionId.length !in 8..120) {
        promise.reject("COMPANION_NOT_READY", "Vuelve a MundoAzul y revisa los permisos.", null)
      } else if (CompanionBridge.pending != null || CompanionBridge.service != null) {
        promise.reject("COMPANION_BUSY", "El acompañamiento ya está iniciado.", null)
      } else {
        val start = CompanionStart(sessionId, emptyMap(), WeakReference(react), promise, head)
        CompanionBridge.pending = start
        startWhenFocused(start, activity, react)
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("replaceHead") { sessionId: String, expectedRevision: String, revision: String, encoded: String ->
      val service = CompanionBridge.service?.takeIf { it.sessionId == sessionId }
      if (service == null || service.headRevision != expectedRevision) false
      else {
        val head = try { CompanionHead.decode(revision, encoded) } catch (_: IllegalArgumentException) { null }
        head != null && service.replaceHead(expectedRevision, head)
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("stop") { sessionId: String -> CompanionBridge.stop(sessionId) }.runOnQueue(Queues.MAIN)
    AsyncFunction("configureWake") { sessionId: String, enabled: Boolean ->
      CompanionBridge.service?.takeIf { it.sessionId == sessionId }?.configureWake(sessionId, enabled)
      CompanionBridge.status(requireNotNull(appContext.reactContext))
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("hide") { sessionId: String -> CompanionBridge.service?.takeIf { it.sessionId == sessionId }?.hideCompanion() }.runOnQueue(Queues.MAIN)
    AsyncFunction("openObservationSettings") {
      appContext.currentActivity?.let { activity ->
        // Settings apps that support it scroll to and highlight «Guía de MundoAzul»; others just open Accesibilidad.
        val key = ComponentName(activity, CompanionObservationService::class.java).flattenToString()
        activity.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).putExtra(":settings:fragment_args_key", key)
          .putExtra(":settings:show_fragment_args", Bundle().apply { putString(":settings:fragment_args_key", key) }))
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("openAssistantSettings") {
      appContext.currentActivity?.let { activity ->
        try { activity.startActivity(Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)) }
        catch (_: Exception) { activity.startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)) }
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("configureScreen") { sessionId: String, enabled: Boolean ->
      CompanionBridge.service?.takeIf { it.sessionId == sessionId }?.configureScreen(sessionId, enabled)
      CompanionBridge.status(requireNotNull(appContext.reactContext))
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("observeScreen") { sessionId: String ->
      CompanionObservationService.active?.observe(sessionId) ?: mapOf("available" to false, "reason" to "accessibility_off")
    }
    /** One requested screenshot of the current app (API 30+), resolved off the main thread; never streamed or stored. */
    AsyncFunction("observeScreenImage") { sessionId: String, promise: Promise ->
      val service = CompanionObservationService.active
      if (service == null) promise.resolve(mapOf("available" to false, "reason" to "accessibility_off"))
      else service.observeImage(sessionId) { promise.resolve(it) }
    }
    AsyncFunction("pointScreen") { sessionId: String, observationId: String, revision: Long, alias: String?, rectangle: Map<String, Int>? ->
      val rect = rectangle?.let { value ->
        val left = value["left"]; val top = value["top"]; val right = value["right"]; val bottom = value["bottom"]
        if (left == null || top == null || right == null || bottom == null) null else ScreenRect(left, top, right, bottom)
      }
      CompanionObservationService.active?.point(sessionId, observationId, revision, alias, rect) == true
    }
    /**
     * Opens the app the person named (or its Play Store page with [store]) while this companion session is on.
     * Off the main thread; never taps, installs or buys. Result: status opened | store_page | store_search |
     * not_installed | ambiguous | invalid | unavailable, plus label, names and visible (null = cannot tell).
     */
    AsyncFunction("openApp") { sessionId: String, name: String, store: Boolean ->
      val service = CompanionBridge.service?.takeIf { it.sessionId == sessionId && it.captureReady }
      if (service == null || name.length > 60) mapOf("status" to "unavailable")
      else AppLauncher.open(service, name, store)
    }
    AsyncFunction("renew") { sessionId: String ->
      CompanionBridge.service?.renew(sessionId) ?: false
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("update") { sessionId: String, phase: String, caption: String, visible: Boolean ->
      CompanionBridge.service?.takeIf { it.sessionId == sessionId }
        ?.present(CompanionPresentation(phase.takeIf { it in listOf("idle", "listening", "thinking", "talking", "error") } ?: "idle", caption.take(240), visible))
    }.runOnQueue(Queues.MAIN)

    /** La cabeza 3D dentro de la app (el control de hablar): solo dibuja, sin servicio ni micrófono. */
    View(CompanionHeadView::class) {
      Events("onUnavailable")
      Prop("appearance") { view: CompanionHeadView, value: CompanionHeadAppearance? -> view.setAppearance(value) }
      Prop("phase") { view: CompanionHeadView, value: String -> view.setPhase(value) }
      Prop("phrase") { view: CompanionHeadView, value: String -> view.setPhrase(value) }
      Prop("facing") { view: CompanionHeadView, value: Int -> view.setFacing(value) }
      Prop("active") { view: CompanionHeadView, value: Boolean -> view.setActive(value) }
      OnViewDestroys { view: CompanionHeadView -> view.release() }
    }
  }

  private fun permitted(activity: Activity) = Settings.canDrawOverlays(activity) &&
    activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED &&
    (Build.VERSION.SDK_INT < 33 || activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

  private fun startWhenFocused(start: CompanionStart, activity: Activity, react: ReactContext) {
    val wait = CompanionFocusWait(SystemClock.elapsedRealtime())
    val poll = object : Runnable {
      override fun run() {
        val requested = CompanionBridge.pending === start
        val resumed = appContext.currentActivity === activity && react.lifecycleState == LifecycleState.RESUMED
        val focused = activity.hasWindowFocus() && !activity.isFinishing && !activity.isDestroyed
        when (wait.decide(SystemClock.elapsedRealtime(), requested, resumed, focused)) {
          FocusDecision.CANCEL -> return
          FocusDecision.EXPIRED -> CompanionBridge.stopPending(start.sessionId)
          FocusDecision.WAIT -> CompanionBridge.main.postDelayed(this, 50)
          FocusDecision.START -> {
            if (!permitted(activity)) { CompanionBridge.stopPending(start.sessionId); return }
            try {
              activity.startForegroundService(Intent(activity, CompanionService::class.java).putExtra("sessionId", start.sessionId))
              CompanionBridge.main.postDelayed({
                if (CompanionBridge.pending === start) CompanionBridge.stopPending(start.sessionId)
              }, 4000)
            } catch (_: Exception) { CompanionBridge.stopPending(start.sessionId) }
          }
        }
      }
    }
    poll.run()
  }
}
