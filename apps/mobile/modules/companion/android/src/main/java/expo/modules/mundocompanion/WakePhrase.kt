package expo.modules.mundocompanion

/**
 * Recognition stays local and only final results count. «Hola» u «oye» (o «hey» si el modelo lo conoce)
 * al empezar a hablar despiertan al personaje, solos o seguidos de lo que sea; «hola mundo azul» también.
 * La palabra que despierta necesita confianza alta, así un ruido cualquiera no lo activa; lo que sigue no
 * cuenta (un «MundoAzul» dicho rápido ya no impide que «hola» lo llame).
 */
internal object WakePhrase {
  private val leads = setOf("hola", "oye", "hey", "ey")
  private val phrases = setOf("hola mundo azul", "oye mundo azul")
  /** La gramática de Vosk: las palabras que no estén en el modelo se ignoran. */
  val grammar = listOf("hola mundo azul", "oye mundo azul", "hola", "oye", "hey", "ey")
  /** [start] y [end]: segundos desde que empezó el reconocedor, como los da Vosk. */
  data class Word(val word: String, val confidence: Double, val start: Double = Double.NaN, val end: Double = Double.NaN)
  fun matches(text: String, words: List<Word>): Boolean {
    val normalized = normalize(text)
    val first = words.firstOrNull() ?: return false
    if (normalized.split(" ").firstOrNull() != first.word.lowercase()) return false
    return first.word.lowercase() in leads && first.confidence.isFinite() && first.confidence >= 0.8
  }
  /** Dónde termina el llamado: tras «azul» si dijo la frase completa, si no tras la primera palabra. */
  fun wakeEnd(text: String, words: List<Word>): Double =
    if (normalize(text) in phrases && words.size == 3) words[2].end else words.firstOrNull()?.end ?: Double.NaN
  private fun normalize(text: String) = text.trim().lowercase().replace(Regex("\\s+"), " ")
}
