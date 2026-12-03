package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class WakePhraseTest {
  private fun words(text: String) = text.split(" ").map { WakePhrase.Word(it, 0.95) }
  @Test fun wakesWithAGreetingAtTheStartSaidClearly() {
    assertTrue(WakePhrase.matches("hola mundo azul", words("hola mundo azul")))
    assertTrue(WakePhrase.matches("oye mundo azul", words("oye mundo azul")))
    assertTrue(WakePhrase.matches("hola", words("hola")))
    assertTrue(WakePhrase.matches("oye", words("oye")))
    assertTrue(WakePhrase.matches("hey", words("hey")))
    assertTrue(WakePhrase.matches("hola [unk]", words("hola [unk]")))
    assertFalse(WakePhrase.matches("hola", emptyList()))
    assertFalse(WakePhrase.matches("hola", words("hola").map { it.copy(confidence = 0.3) }))
    assertFalse(WakePhrase.matches("hola", words("hola").map { it.copy(confidence = Double.NaN) }))
    assertFalse(WakePhrase.matches("hola mundo azul", words("hola mundo azul").map { it.copy(confidence = 0.3) }))
    // Un «MundoAzul» dicho rápido no impide que un «hola» claro lo llame.
    assertTrue(WakePhrase.matches("hola mundo azul", listOf(WakePhrase.Word("hola", 0.97), WakePhrase.Word("mundo", 0.5), WakePhrase.Word("azul", 0.6))))
    assertFalse(WakePhrase.matches("[unk]", words("[unk]")))
    assertFalse(WakePhrase.matches("[unk] hola", words("[unk] hola")))
  }

  @Test fun theCallEndsAfterTheWholePhraseOrAfterTheFirstWord() {
    val full = listOf(WakePhrase.Word("hola", 1.0, 0.2, 0.5), WakePhrase.Word("mundo", 1.0, 0.5, 0.8), WakePhrase.Word("azul", 1.0, 0.8, 1.1))
    assertEquals(1.1, WakePhrase.wakeEnd("hola mundo azul", full), 1e-9)
    assertEquals(0.5, WakePhrase.wakeEnd("hola azul", listOf(full[0], full[2])), 1e-9)
    assertTrue(WakePhrase.wakeEnd("hola", emptyList()).isNaN())
  }
}
