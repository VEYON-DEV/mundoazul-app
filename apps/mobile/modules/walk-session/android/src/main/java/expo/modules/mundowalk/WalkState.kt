package expo.modules.mundowalk

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import android.provider.Settings
import org.json.JSONObject
import java.io.File

/** Time is monotonic, capped to the remaining lap and independent of JS ticks. */
class WalkState(val json: JSONObject) {
  val id get() = json.getString("id")
  val owner get() = json.getString("owner")
  val base get() = json.getInt("base")
  val lap get() = base % 10
  val limit get() = (10 - lap) * 60_000L
  var status: String
    get() = json.getString("status")
    set(value) { json.put("status", value) }
  fun elapsed(now: Long = SystemClock.elapsedRealtime()): Long {
    val since = json.optLong("since")
    val delta = if (status == "caminando" && since <= now) now - since else 0
    return (json.optLong("accum") + delta).coerceIn(0, limit)
  }
  fun transition(next: String) {
    json.put("accum", elapsed()).put("since", SystemClock.elapsedRealtime())
    status = next
  }
  fun snapshot(): Map<String, Any> = mapOf("id" to id, "day" to json.getString("day"), "base" to base,
    "lap" to lap, "elapsed" to elapsed() / 1000.0, "status" to status)
}

class WalkStore(private val context: Context) {
  private val prefs = context.getSharedPreferences("walk-session", Context.MODE_PRIVATE)
  fun read(): WalkState? = try {
    prefs.getString("state", null)?.let { raw ->
      WalkState(JSONObject(raw)).also {
        // A reboot invalidates elapsedRealtime. Pause, never credit powered-off time.
        if (it.status == "caminando" && (it.json.optLong("since") > SystemClock.elapsedRealtime() ||
            it.json.optInt("boot", -1) != boot())) {
          it.status = "pausa"; write(it)
        }
      }
    }
  } catch (_: Exception) { clear(); null }
  fun write(state: WalkState) { prefs.edit().putString("state", state.json.toString()).apply() }
  fun clear() { prefs.edit().remove("state").apply() }
  private fun boot() = Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, -1)
  fun create(owner: String, raw: String): WalkState {
    require(owner.length in 1..128 && raw.length <= 24_000)
    val j = JSONObject(raw)
    require(j.getString("id").matches(Regex("[a-fA-F0-9-]{36}")))
    require(j.getString("day").matches(Regex("\\d{4}-\\d{2}-\\d{2}")))
    require(j.getInt("base") in 0..990)
    require(localFile(j.getString("music")) != null)
    val cues = j.getJSONObject("cues")
    require(cues.length() <= 12)
    cues.keys().forEach { key ->
      require(key in listOf("start", "pause", "resume", "finish", "1", "3", "5", "7", "9"))
      val list = cues.getJSONArray(key)
      require(list.length() in 1..4)
      for (i in 0 until list.length()) require(localFile(list.getString(i)) != null)
    }
    require(j.getDouble("rate") in 0.8..1.2)
    return WalkState(j.put("owner", owner).put("status", "caminando").put("accum", 0)
      .put("since", SystemClock.elapsedRealtime()).put("boot", boot()).put("mark", j.getInt("base") % 10))
  }
  /** Accept only bundled/copied assets under this app's private directories. */
  fun localFile(raw: String): String? = try {
    val uri = Uri.parse(raw)
    if (uri.scheme != "file") null else {
      val f = File(requireNotNull(uri.path)).canonicalFile
      val allowed = listOf(context.filesDir, context.cacheDir).any { f.path.startsWith(it.canonicalPath + File.separator) }
      if (allowed && f.isFile) f.path else null
    }
  } catch (_: Exception) { null }
}
