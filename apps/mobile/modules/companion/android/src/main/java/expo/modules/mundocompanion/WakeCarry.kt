package expo.modules.mundocompanion

import kotlin.math.sqrt

/**
 * Lo que la persona dijo junto con «hola», «oye» o «hey»: «Oye, ¿puedes ver mi pantalla?» de un tirón. El
 * lector solo lo sabe al terminar la frase, cuando el turno aún no graba; sin esto, el pedido se perdía.
 * Solo RAM: la frase en curso (como mucho [KEEP_SAMPLES]) se borra en cada final sin «hola» y al entregarla.
 * Se entrega desde justo antes de la palabra, nunca lo dicho antes, y solo si siguió hablando después de ella:
 * «hola» solo abre el turno como siempre, para que diga lo que necesita con calma.
 */
internal class WakeCarry {
  companion object {
    const val RATE = 16000
    /** El mismo umbral de voz que usa el dictado al decidir si escuchó algo. */
    const val VOICE_RMS = 0.012
    private const val KEEP_SAMPLES = 12 * RATE
    /** Lo que se entrega al turno: cabe en su grabación de 15 s y le deja tiempo para seguir. */
    const val MAX_SAMPLES = 8 * RATE
    private const val BEFORE = RATE * 3 / 10
    private const val TAIL = RATE * 3 / 10
    /** Voz después de la palabra para tratarla como un pedido y no como un llamado. */
    private const val REQUEST = RATE * 4 / 10
    fun rms(samples: ShortArray, count: Int = samples.size): Double {
      if (count <= 0) return 0.0
      var energy = 0.0
      for (i in 0 until count) { val value = samples[i].toDouble(); energy += value * value }
      return sqrt(energy / count) / 32768
    }
  }
  private class Chunk(val at: Long, val pcm: ShortArray, val voiced: Boolean)
  private val chunks = ArrayDeque<Chunk>()
  /** Muestras recibidas desde que se creó el reconocedor: los tiempos de Vosk cuentan desde ahí. */
  private var fed = 0L
  private var kept = 0

  fun add(samples: ShortArray, count: Int) {
    if (count <= 0) return
    val copy = samples.copyOf(count)
    chunks.addLast(Chunk(fed, copy, rms(copy) >= VOICE_RMS))
    fed += count; kept += count
    while (kept > KEEP_SAMPLES && chunks.size > 1) chunks.removeFirst().let { kept -= it.pcm.size; it.pcm.fill(0) }
  }

  /** Una frase terminó sin llamarlo: se olvida. */
  fun reset() { for (chunk in chunks) chunk.pcm.fill(0); chunks.clear(); kept = 0 }

  /**
   * [leadStart]: dónde empieza la palabra que lo llamó; [wakeEnd]: dónde termina el llamado («hola» o
   * «hola mundo azul»), en segundos de Vosk. PCM16LE desde justo antes de la palabra hasta poco después de la
   * última voz; null (y borrado) si después del llamado no habló. Siempre deja la frase vacía.
   */
  fun take(leadStart: Double, wakeEnd: Double): ByteArray? {
    try {
      if (!leadStart.isFinite() || !wakeEnd.isFinite()) return null
      val end = (wakeEnd * RATE).toLong()
      if (chunks.filter { it.voiced && it.at >= end }.sumOf { it.pcm.size } < REQUEST) return null
      val from = (leadStart * RATE).toLong() - BEFORE
      val lastVoice = chunks.last { it.voiced }.let { it.at + it.pcm.size }
      val picked = chunks.filter { it.at + it.pcm.size > from && it.at < lastVoice + TAIL }
      val samples = minOf(MAX_SAMPLES, picked.sumOf { it.pcm.size })
      val out = ByteArray(samples * 2)
      var written = 0
      for (chunk in picked) for (value in chunk.pcm) {
        if (written >= samples) break
        out[written * 2] = value.toInt().toByte(); out[written * 2 + 1] = (value.toInt() shr 8).toByte()
        written++
      }
      return out
    } finally { reset() }
  }
}
