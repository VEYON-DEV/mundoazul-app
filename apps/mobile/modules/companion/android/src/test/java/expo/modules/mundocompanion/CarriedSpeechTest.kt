package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class CarriedSpeechTest {
  private var now = 0L
  private val pending = ArrayList<Runnable>()
  private val carried = CarriedSpeech(5000, { now }) { pending.add(it) }

  @Test fun onlyTheTurnThatTheWakeOpenedTakesItOnce() {
    val pcm = byteArrayOf(1, 2, 3, 4)
    carried.put("s1", 7, pcm)
    assertNull(carried.take("s1", 6))
    assertTrue(pcm.all { it == 0.toByte() }) // la toma equivocada lo borra
    val next = byteArrayOf(5, 6)
    carried.put("s1", 8, next)
    assertSame(next, carried.take("s1", 8))
    assertNull(carried.take("s1", 8))
  }

  @Test fun anotherSessionLateTurnDropOrExpiryNeverGetsIt() {
    val pcm = byteArrayOf(9, 9)
    carried.put("s1", 1, pcm)
    assertNull(carried.take("s2", 1))
    carried.put("s1", 1, byteArrayOf(1))
    now = 5001
    assertNull(carried.take("s1", 1))
    val dropped = byteArrayOf(3, 3)
    carried.put("s1", 2, dropped); carried.drop()
    assertTrue(dropped.all { it == 0.toByte() })
    assertNull(carried.take("s1", 2))
    val expired = byteArrayOf(4, 4)
    carried.put("s1", 3, expired); pending.last().run()
    assertTrue(expired.all { it == 0.toByte() })
    assertNull(carried.take("s1", 3))
  }

  @Test fun aNewCallReplacesAndErasesTheOldOne() {
    val old = byteArrayOf(7, 7)
    carried.put("s1", 1, old)
    carried.put("s1", 2, byteArrayOf(8))
    assertTrue(old.all { it == 0.toByte() })
    pending.first().run() // el vencimiento del viejo no toca al nuevo
    assertArrayEquals(byteArrayOf(8), carried.take("s1", 2))
  }
}
