package expo.modules.mundocompanion

import android.content.Context
import org.json.JSONObject
import org.vosk.Model
import java.io.File
import java.security.MessageDigest

/** APK-supplied, pinned offline model, copied only into this app's no-backup directory. */
internal object WakeModel {
  private const val ASSETS = "mundo-wake-es-0.42"
  fun available(context: Context) = runCatching { context.assets.open("$ASSETS/manifest.json").close(); true }.getOrDefault(false)
  fun load(context: Context): Model {
    val manifest = JSONObject(context.assets.open("$ASSETS/manifest.json").bufferedReader().use { it.readText() })
    check(manifest.getString("model") == "vosk-model-small-es-0.42")
    val directory = File(context.noBackupFilesDir, ASSETS).apply { mkdirs() }
    val files = manifest.getJSONArray("files")
    check(files.length() in 1..40)
    for (i in 0 until files.length()) {
      val entry = files.getJSONObject(i)
      val relative = entry.getString("path")
      check(relative.matches(Regex("[a-zA-Z0-9_./-]+")) && !relative.startsWith("/") && relative.split('/').none { it == ".." })
      val expected = entry.getString("sha256")
      check(expected.matches(Regex("[a-f0-9]{64}")))
      val destination = File(directory, relative)
      if (!destination.isFile || hash(destination) != expected) {
        destination.parentFile!!.mkdirs()
        val temporary = File(destination.parentFile, destination.name + ".copying")
        context.assets.open("$ASSETS/$relative").use { source -> temporary.outputStream().use { source.copyTo(it) } }
        check(hash(temporary) == expected) { "wake-model-integrity" }
        check(temporary.renameTo(destination)) { "wake-model-copy" }
      }
    }
    return Model(directory.absolutePath)
  }
  private fun hash(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input -> val buffer = ByteArray(65536); while (true) { val n = input.read(buffer); if (n < 0) break; digest.update(buffer, 0, n) } }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }
}
