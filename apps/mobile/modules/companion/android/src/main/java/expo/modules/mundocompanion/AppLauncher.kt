package expo.modules.mundocompanion

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

/**
 * Opens an app the person named, or its Play Store page, while the companion is on. Never taps, installs or
 * buys: the person still presses «Instalar», «Abrir» or anything else. Launcher apps are visible through the
 * manifest's MAIN/LAUNCHER query (no QUERY_ALL_PACKAGES). Runs off the main thread; only startActivity posts
 * to it. The result says what Android did and, when the screen guide is on, whether that app is now in front.
 */
internal object AppLauncher {
  private const val STORE = "com.android.vending"
  private const val VERIFY_MS = 2000L

  fun open(context: Context, query: String, store: Boolean): Map<String, Any?> {
    val asked = query.trim().take(60)
    if (AppMatch.words(asked).isEmpty()) return mapOf("status" to "invalid")
    val match = AppMatch.choose(asked, launchable(context))
    if (match.kind == AppMatchKind.AMBIGUOUS) return mapOf("status" to "ambiguous", "names" to match.names)
    val found = match.app.takeIf { match.kind == AppMatchKind.FOUND }
    if (!store) {
      if (found == null) return mapOf("status" to "not_installed", "names" to match.names)
      val launch = context.packageManager.getLaunchIntentForPackage(found.packageName)
        ?: return mapOf("status" to "unavailable", "label" to found.label)
      if (!start(context, launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)))
        return mapOf("status" to "unavailable", "label" to found.label)
      return mapOf("status" to "opened", "label" to found.label, "visible" to inFront(found.packageName))
    }
    // Installed: its own page (Actualizar/Abrir/Desinstalar are the person's). Not installed: a search by its name.
    val path = if (found != null) "details?id=${Uri.encode(found.packageName)}" else "search?q=${Uri.encode(asked)}&c=apps"
    val market = Intent(Intent.ACTION_VIEW, Uri.parse("market://$path")).setPackage(STORE)
    val web = Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/${if (found != null) "apps/" else ""}$path"))
    val opened = start(context, market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) || start(context, web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    if (!opened) return mapOf("status" to "unavailable")
    return mapOf("status" to if (found != null) "store_page" else "store_search", "label" to (found?.label ?: asked),
      "visible" to inFront(STORE))
  }

  private fun launchable(context: Context): List<LaunchableApp> {
    val pm = context.packageManager
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val found = if (Build.VERSION.SDK_INT >= 33) pm.queryIntentActivities(home, PackageManager.ResolveInfoFlags.of(0))
      else @Suppress("DEPRECATION") pm.queryIntentActivities(home, 0)
    return found.mapNotNull { info ->
      val label = runCatching { info.loadLabel(pm).toString().trim() }.getOrNull()
      val app = info.activityInfo?.packageName
      if (label.isNullOrEmpty() || label.length > 80 || app.isNullOrEmpty()) null else LaunchableApp(label, app)
    }
  }

  /** From the companion's own context (its overlay is on screen, which Android allows to start an activity). */
  private fun start(context: Context, intent: Intent): Boolean {
    val done = CompletableFuture<Boolean>()
    CompanionBridge.main.post {
      done.complete(try { context.startActivity(intent); true } catch (_: ActivityNotFoundException) { false } catch (_: SecurityException) { false })
    }
    return try { done.get(1000, TimeUnit.MILLISECONDS) } catch (_: Exception) { false }
  }

  /** true/false when the screen guide can see the front app; null when it cannot tell (guide off). */
  private fun inFront(app: String): Boolean? {
    val observer = CompanionObservationService.active ?: return null
    val until = SystemClock.elapsedRealtime() + VERIFY_MS
    while (SystemClock.elapsedRealtime() < until) {
      if (observer.frontApp() == app) return true
      Thread.sleep(150)
    }
    return false
  }
}
