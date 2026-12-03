package expo.modules.mundocompanion

import java.text.Normalizer
import java.util.Locale

/** First supported guide: WhatsApp. Never exports arbitrary chat/account/message text. */
internal object ScreenControlPolicy {
  fun supported(app: String) = app == "com.whatsapp" || app == "com.whatsapp.w4b"
  private fun key(text: String) = Normalizer.normalize(text, Normalizer.Form.NFD)
    .replace(Regex("\\p{M}"), "").trim().lowercase(Locale.ROOT).replace(Regex("\\s+"), " ")
  private val labels = mapOf(
    "enviar" to "Enviar", "send" to "Enviar", "enviar mensaje" to "Enviar mensaje",
    "send message" to "Enviar mensaje", "adjuntar" to "Adjuntar", "attach" to "Adjuntar",
    "adjuntar archivo" to "Adjuntar", "mas opciones" to "Más opciones", "more options" to "Más opciones",
    "menu" to "Menú", "buscar" to "Buscar", "search" to "Buscar", "atras" to "Atrás", "back" to "Atrás",
    "camara" to "Cámara", "camera" to "Cámara", "galeria" to "Galería", "gallery" to "Galería",
    "fotos" to "Fotos", "photos" to "Fotos", "foto" to "Foto", "photo" to "Foto",
    "videollamada" to "Videollamada", "video call" to "Videollamada", "llamada" to "Llamada",
    "voice call" to "Llamada", "llamar" to "Llamar", "call" to "Llamar",
    "nuevo chat" to "Nuevo chat", "new chat" to "Nuevo chat", "chats" to "Chats",
    "mensaje" to "Mensaje", "message" to "Mensaje", "escribe un mensaje" to "Mensaje",
    "type a message" to "Mensaje", "cerrar" to "Cerrar", "close" to "Cerrar",
    "cancelar" to "Cancelar", "cancel" to "Cancelar", "aceptar" to "Aceptar", "ok" to "Aceptar",
    "audio" to "Audio", "documento" to "Documento", "document" to "Documento",
    "contacto" to "Contacto", "contact" to "Contacto", "ubicacion" to "Ubicación", "location" to "Ubicación",
  )
  /** Recognize this app-owned button without exporting its long accessibility help. */
  fun resourceLabel(id: String?, app: String?, role: String?, clickable: Boolean): String? {
    if (!supported(app.orEmpty()) || !clickable || role !in listOf("android.widget.Button", "android.widget.ImageButton")) return null
    return when (id) {
      "com.whatsapp:id/voice_note_btn", "com.whatsapp.w4b:id/voice_note_btn" -> "Micrófono para mensajes de voz"
      else -> null
    }
  }
  fun label(raw: String?, editable: Boolean): String? {
    if (editable) return "Campo para escribir"
    if (raw == null || raw.length > 60) return null
    return labels[key(raw)]
  }
  fun role(raw: String?): String = when (raw?.substringAfterLast('.')) {
    "Button", "ImageButton" -> "Button"
    "EditText" -> "EditText"
    "CheckBox", "Switch", "RadioButton", "ToggleButton" -> "Choice"
    else -> "control"
  }
}
