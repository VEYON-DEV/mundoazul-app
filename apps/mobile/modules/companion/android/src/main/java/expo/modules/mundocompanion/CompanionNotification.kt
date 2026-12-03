package expo.modules.mundocompanion

/**
 * What the companion's notification may say. «hola», «oye» o «hey» only while the local reader is
 * really listening; paused, failed or missing model say so. Without the phrase the microphone
 * is used when the person taps, never announced as always on.
 */
internal object CompanionNotificationCopy {
  fun title(microphone: Boolean, hidden: Boolean, headLost: Boolean) = when {
    microphone && hidden -> "Tu personaje está oculto"
    microphone -> "Tu personaje te acompaña"
    headLost -> "Vuelve a MundoAzul"
    else -> "Preparando tu personaje"
  }

  /** [phrase] is the reader's reason while the person has the phrase on (or model_missing); null when it is off. */
  fun text(microphone: Boolean, hidden: Boolean, listening: Boolean, phrase: String?) = when {
    !microphone -> "Puedes detener el acompañamiento."
    listening && hidden -> "Atento a «hola», «oye» o «hey». Toca Mostrar para verlo o Detener para dejar de escuchar."
    listening -> "Atento a «hola», «oye» o «hey», sin internet. Toca tu personaje para hablarle."
    phrase == "preparing" -> "Preparando el «hola». Toca tu personaje para hablarle."
    phrase == "unavailable" -> "No pude encender el «hola». Toca tu personaje para hablarle."
    phrase == "model_missing" -> "Este celular no trae el «hola». Toca tu personaje para hablarle."
    phrase != null -> "El «hola» está en pausa. Toca tu personaje para hablarle."
    hidden -> "Oculto no te escucha. Toca Mostrar para verlo."
    else -> "Toca tu personaje para hablarle. Puedes detenerlo aquí."
  }
}
