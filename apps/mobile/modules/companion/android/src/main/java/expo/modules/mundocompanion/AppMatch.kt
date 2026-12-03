package expo.modules.mundocompanion

import java.text.Normalizer
import java.util.Locale

/** An app the phone's launcher shows: its visible name and its package (never shown to the model). */
internal data class LaunchableApp(val label: String, val packageName: String)

internal enum class AppMatchKind { FOUND, AMBIGUOUS, NOT_FOUND }

/** [app] for FOUND; [names] are the tied names (AMBIGUOUS) or a few similar ones (NOT_FOUND), at most five. */
internal data class AppMatchResult(val kind: AppMatchKind, val app: LaunchableApp? = null, val names: List<String> = emptyList())

/**
 * Pure: the app a person named («YouTube», «la cámara», «whatsapp») among the launcher's apps, by visible name
 * only. No fixed catalogue; accents, case, spaces and fillers like «la app de» do not matter. A guess is never
 * opened: a near name or a tie comes back as names for the model to choose and call again.
 */
internal object AppMatch {
  private val fillers = setOf("la", "el", "los", "las", "app", "aplicacion", "de", "del", "mi", "mis", "un", "una", "the")
  private const val SIMILAR = 5

  fun words(text: String): List<String> =
    Normalizer.normalize(text, Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").lowercase(Locale.ROOT)
      .replace(Regex("[^\\p{L}\\p{N}]+"), " ").trim().split(' ').filter { it.isNotEmpty() && it !in fillers }

  /** 3: the same name; 2: one name holds every word of the other («WhatsApp» in «WhatsApp Business»); 1: close; 0: no. */
  fun score(query: String, label: String): Int {
    val asked = words(query)
    val named = words(label)
    if (asked.isEmpty() || named.isEmpty()) return 0
    if (asked == named || asked.joinToString("") == named.joinToString("")) return 3
    if (named.containsAll(asked) || asked.containsAll(named)) return 2
    val a = asked.joinToString("")
    val b = named.joinToString("")
    val near = a.length >= 4 && b.length >= 4 && distance(a, b) <= maxOf(1, minOf(a.length, b.length) / 4)
    return if (near || asked.any { word -> word.length >= 4 && named.any { it.startsWith(word) || word.startsWith(it) && it.length >= 4 } }) 1 else 0
  }

  fun choose(query: String, apps: List<LaunchableApp>): AppMatchResult {
    val unique = apps.distinctBy { it.packageName }
    val scored = unique.map { it to score(query, it.label) }.filter { it.second > 0 }
    val best = scored.maxOfOrNull { it.second } ?: return AppMatchResult(AppMatchKind.NOT_FOUND)
    val top = scored.filter { it.second == best }.map { it.first }
    if (best >= 2 && top.size == 1) return AppMatchResult(AppMatchKind.FOUND, top.single())
    // Exact names win over longer ones; still tied (two apps with one name) → the model asks or picks by name.
    if (best >= 2) return AppMatchResult(AppMatchKind.AMBIGUOUS, names = top.map { it.label }.distinct().sorted().take(SIMILAR))
    return AppMatchResult(AppMatchKind.NOT_FOUND, names = top.map { it.label }.distinct().sorted().take(SIMILAR))
  }

  private fun distance(a: String, b: String): Int {
    var previous = IntArray(b.length + 1) { it }
    for (i in 1..a.length) {
      val current = IntArray(b.length + 1)
      current[0] = i
      for (j in 1..b.length) {
        current[j] = minOf(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1)
      }
      previous = current
    }
    return previous[b.length]
  }
}
