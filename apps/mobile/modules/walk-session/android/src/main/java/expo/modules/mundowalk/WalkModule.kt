package expo.modules.mundowalk

import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.app.NotificationManager
import com.facebook.react.bridge.ReactContext
import com.facebook.react.common.LifecycleState
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WalkModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  override fun definition() = ModuleDefinition {
    Name("MundoWalkSession")
    OnActivityEntersBackground { main.post { WalkService.current?.clearDuck() } }
    AsyncFunction("status") { owner: String ->
      val context = requireNotNull(appContext.reactContext)
      val live = WalkService.current
      val state = WalkStore(context).read()
      if (state?.owner == owner) live?.takeIf { it.owns(owner, state.id) }?.snapshot() ?: state.snapshot() else null
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("start") { owner: String, raw: String, promise: Promise ->
      val context = appContext.reactContext as? ReactContext
      val activity = appContext.currentActivity
      if (context == null || activity == null || context.lifecycleState != LifecycleState.RESUMED) {
        promise.reject("WALK_NOT_FOREGROUND", "Vuelve a Mundo Azul para empezar.", null)
      } else {
        val store = WalkStore(context)
        var created: String? = null
        try {
          check(store.read() == null && WalkService.current == null) // Reconcile and await retirement first.
          val s = store.create(owner, raw)
          created = s.id
          store.write(s)
          activity.startForegroundService(Intent(activity, WalkService::class.java).setAction("start").putExtra("id", s.id))
          val until = SystemClock.elapsedRealtime() + 4000
          val poll = object : Runnable {
            override fun run() {
              when {
                WalkService.current?.owns(owner, s.id) == true -> promise.resolve(WalkService.current?.snapshot())
                store.read()?.id != s.id -> promise.reject("WALK_CANCELLED", "No se inició la caminata.", null)
                SystemClock.elapsedRealtime() >= until -> {
                  WalkService.current?.takeIf { it.owns(owner, s.id) }?.command("discard")
                  if (store.read()?.id == s.id) store.clear()
                  promise.reject("WALK_START_FAILED", "No pude iniciar la caminata. Vuelve a intentarlo.", null)
                }
                else -> main.postDelayed(this, 50)
              }
            }
          }
          main.post(poll)
        } catch (_: Exception) {
          // Do not overwrite a pre-existing owner/session on a failed start.
          if (created != null && store.read()?.id == created) store.clear()
          promise.reject("WALK_START_FAILED", "No pude iniciar la caminata. Revisa las notificaciones y vuelve a intentarlo.", null)
        }
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("command") { owner: String, id: String, action: String ->
      val context = requireNotNull(appContext.reactContext)
      val store = WalkStore(context)
      val s = store.read()
      if (s?.owner != owner || s.id != id) null else {
        val live = WalkService.current
        if (live?.owns(owner, id) == true) live.command(action)
        else if (action == "discard") store.clear()
        else if (action == "finish" || action == "pause") { s.transition(if (action == "finish") "fin" else "pausa"); store.write(s) }
        else if (action == "resume" && (context as ReactContext).lifecycleState == LifecycleState.RESUMED) {
          context.startForegroundService(Intent(context, WalkService::class.java).setAction("resume").putExtra("id", id))
        }
        if (action == "discard") context.getSystemService(NotificationManager::class.java).cancel(WalkService.NOTIFICATION)
        store.read()?.takeIf { it.owner == owner }?.snapshot()
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("policy") { owner: String, id: String, music: Boolean, speech: Boolean, duck: String ->
      if (duck in listOf("none", "speech", "capture"))
        WalkService.current?.takeIf { it.owns(owner, id) }?.policy(music, speech, duck)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("reconcileOwner") { owner: String ->
      val context = requireNotNull(appContext.reactContext)
      val store = WalkStore(context)
      store.read()?.takeIf { it.owner != owner }?.let { old ->
        WalkService.current?.takeIf { it.owns(old.owner, old.id) }?.command("discard")
        if (store.read()?.id == old.id) store.clear()
        context.getSystemService(NotificationManager::class.java).cancel(WalkService.NOTIFICATION)
      }
    }.runOnQueue(Queues.MAIN)
  }
}
