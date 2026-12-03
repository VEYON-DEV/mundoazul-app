package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class CompanionNotificationCopyTest {
  private fun text(listening: Boolean = false, phrase: String? = null, hidden: Boolean = false, microphone: Boolean = true) =
    CompanionNotificationCopy.text(microphone, hidden, listening, phrase)

  @Test fun announcesThePhraseOnlyWhileTheReaderReallyListens() {
    assertTrue(text(listening = true, phrase = "ready").startsWith("Atento a «hola», «oye» o «hey»"))
    for (phrase in listOf(null, "preparing", "paused", "unavailable", "model_missing")) {
      assertFalse(phrase.toString(), text(phrase = phrase).startsWith("Atento"))
    }
  }

  @Test fun namesEachReasonWithoutPromisingListening() {
    assertEquals("Preparando el «hola». Toca tu personaje para hablarle.", text(phrase = "preparing"))
    assertEquals("No pude encender el «hola». Toca tu personaje para hablarle.", text(phrase = "unavailable"))
    assertEquals("Este celular no trae el «hola». Toca tu personaje para hablarle.", text(phrase = "model_missing"))
    assertEquals("El «hola» está en pausa. Toca tu personaje para hablarle.", text(phrase = "paused"))
    assertEquals("Toca tu personaje para hablarle. Puedes detenerlo aquí.", text())
  }

  @Test fun hiddenSaysHowToComeBackAndWhetherItStillListens() {
    assertEquals("Oculto no te escucha. Toca Mostrar para verlo.", text(hidden = true))
    assertTrue(text(hidden = true, listening = true, phrase = "ready").contains("Toca Mostrar"))
    assertEquals("Tu personaje está oculto", CompanionNotificationCopy.title(microphone = true, hidden = true, headLost = false))
  }

  @Test fun withoutMicrophoneItNeverMentionsThePhrase() {
    assertEquals("Puedes detener el acompañamiento.", text(microphone = false, listening = true, phrase = "ready"))
    assertEquals("Vuelve a MundoAzul", CompanionNotificationCopy.title(microphone = false, hidden = false, headLost = true))
    assertEquals("Preparando tu personaje", CompanionNotificationCopy.title(microphone = false, hidden = false, headLost = false))
  }
}
