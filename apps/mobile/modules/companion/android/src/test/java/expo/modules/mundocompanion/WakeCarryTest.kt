package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class WakeCarryTest {
  private val rate = WakeCarry.RATE
  /** 100 ms: voz (amplitud alta) o silencio, como los entrega el lector. */
  private fun chunk(voice: Boolean, value: Short = 3000) = ShortArray(rate / 10) { if (voice) (if (it % 2 == 0) value else (-value).toShort()) else 0 }
  private fun feed(carry: WakeCarry, pattern: String) { for (c in pattern) { val samples = chunk(c == 'v'); carry.add(samples, samples.size) } }
  private fun sample(bytes: ByteArray, index: Int) = (bytes[index * 2].toInt() and 0xff) or (bytes[index * 2 + 1].toInt() shl 8)

  @Test fun aLoneHolaOpensTheTurnWithoutCarryingAnything() {
    val carry = WakeCarry()
    feed(carry, "..vvvv.......") // «hola» de 0,4 s y silencio
    assertNull(carry.take(0.2, 0.6))
    // Lo que había quedó borrado: otra toma no devuelve nada.
    assertNull(carry.take(0.0, 0.0))
  }

  @Test fun holaWithARequestCarriesFromJustBeforeTheWordToShortlyAfterTheLastVoice() {
    val carry = WakeCarry()
    feed(carry, "vvvvvv......vvvvvvvvvvvvvv.......") // algo dicho antes, «hola» en 1,2 s y el pedido hasta 2,6 s
    val pcm = carry.take(1.2, 1.5)!!
    // Desde 0,9 s (0,3 s antes de la palabra) hasta 2,9 s (0,3 s después de la última voz): nada de lo dicho antes.
    assertEquals((2.9 - 0.9) * rate * 2, pcm.size.toDouble(), rate * 0.2)
    assertEquals(0, sample(pcm, 0))
    assertTrue((0 until pcm.size / 2).any { sample(pcm, it) != 0 })
  }

  @Test fun theWholePhraseIsTheCallNotARequest() {
    val carry = WakeCarry()
    feed(carry, "..vvvvvvvvv......") // «Hola, MundoAzul» y silencio
    assertNull(carry.take(0.2, 1.1))
  }

  @Test fun aFinishedSentenceWithoutTheCallIsForgotten() {
    val carry = WakeCarry()
    feed(carry, "vvvvvvvvvv....")
    carry.reset()
    feed(carry, "..vvvv.......")
    // Los tiempos siguen contando desde el inicio: «hola» está en 1,6–2,0 s y la frase anterior ya no está.
    assertNull(carry.take(1.6, 2.0))
    // Algo dicho antes en la misma frase (2,7–3,7 s), «oye» en 4,3–4,7 s y el pedido hasta 5,5 s.
    feed(carry, "vvvvvvvvvv....")
    feed(carry, "..vvvv.vvvvvvv...")
    val pcm = carry.take(4.3, 4.7)!!
    assertTrue(pcm.size.toString(), pcm.size in (1.8 * rate * 2).toInt()..(1.9 * rate * 2).toInt())
    assertTrue((0 until rate / 5).all { sample(pcm, it) == 0 }) // empieza en el silencio antes de «oye», no en lo anterior
  }

  @Test fun neverCarriesMoreThanEightSecondsNorInvalidTimes() {
    val carry = WakeCarry()
    feed(carry, "v".repeat(110))
    assertEquals(WakeCarry.MAX_SAMPLES * 2, carry.take(0.0, 0.4)!!.size)
    feed(carry, "vvvvvvvvvv")
    assertNull(carry.take(Double.NaN, 0.4))
  }

  @Test fun quietRoomNoiseIsNotSpeech() {
    val carry = WakeCarry()
    for (i in 0 until 30) { val quiet = chunk(true, 200); carry.add(quiet, quiet.size) }
    assertNull(carry.take(0.0, 0.4))
  }
}
