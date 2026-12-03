package expo.modules.mundocompanion

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.ViewGroup
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import expo.modules.mundocompanion.render3d.Head3dView

private const val TAG = "CompanionHeadView"
private val PHASES = setOf("idle", "listening", "thinking", "talking", "error")

/** Una sola prop para la cabeza: la revisión y sus bytes llegan juntos, nunca la revisión de una con los bytes de otra. */
class CompanionHeadAppearance : Record {
  @Field val revision: String = ""
  @Field val base64: String = ""
}

/**
 * La cabeza 3D viva dentro de MundoAzul: el control para hablarle a tu
 * personaje. Es el mismo Head3dView de la ventana sobre otras apps, sin servicio
 * en primer plano ni permiso del micrófono: aquí solo dibuja. La cabeza pasa por
 * CompanionHead.decode antes de llegar a la GPU. Las props de una misma tanda se
 * aplican juntas (una frase nueva mientras habla renueva su vaivén). Si no se
 * puede mostrar avisa una sola vez (onUnavailable) y nunca después de soltarla;
 * JS deja el control sin cara. No es táctil ni la lee TalkBack: el control de
 * React Native que la envuelve sí. Solo desde el hilo principal.
 */
@SuppressLint("ViewConstructor")
class CompanionHeadView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // El TextureView es una vista nativa hija: Android la mide y la acomoda.
  override val shouldUseAndroidLayout = true

  private val onUnavailable by EventDispatcher<Map<String, Any>>()
  private val main = Handler(Looper.getMainLooper())
  private val head = Head3dView(context, ::fail)
  private val flush = Runnable { sync() }

  // Lo que pide JS y lo que ya se le pasó al dibujante.
  private var appearance: Pair<String, String>? = null
  private var decoded: Pair<String, String>? = null
  private var phase = "idle"
  private var phrase = ""
  private var facing = 1
  private var active = true
  private var shownPhase = ""
  private var shownPhrase = ""

  private var queued = false
  private var failed = false
  private var released = false

  init {
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    // Sin cabeza decodificada no se pide superficie ni GPU.
    head.visibility = View.INVISIBLE
    addView(head, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
  }

  fun setAppearance(next: CompanionHeadAppearance?) {
    appearance = next?.let { it.revision to it.base64 }
    queue()
  }

  fun setPhase(next: String) {
    phase = if (next in PHASES) next else "idle"
    queue()
  }

  fun setPhrase(next: String) {
    phrase = next
    queue()
  }

  /** 1 mira hacia la derecha de la pantalla, -1 hacia la izquierda. */
  fun setFacing(next: Int) {
    facing = if (next < 0) -1 else 1
    queue()
  }

  /** false: oculta la cabeza y suelta la GPU (la cabeza queda en memoria para volver). */
  fun setActive(next: Boolean) {
    active = next
    queue()
  }

  /** La vista se destruye: deja de dibujar, suelta GPU e hilo y ya no avisa; idempotente. */
  fun release() {
    if (released) return
    released = true
    main.removeCallbacks(flush)
    head.release()
  }

  // Los setters de una tanda de props corren seguidos en el hilo principal: se aplican al terminar.
  private fun queue() {
    if (queued || released || failed) return
    queued = true
    main.post(flush)
  }

  private fun sync() {
    queued = false
    if (released || failed) return
    val wanted = appearance
    if (wanted != null && wanted != decoded) {
      val next = try {
        CompanionHead.decode(wanted.first, wanted.second)
      } catch (_: IllegalArgumentException) {
        return fail("head_invalid")
      }
      decoded = wanted
      head.setHead(next.packet)
    }
    head.visibility = if (active && wanted != null && decoded != null) View.VISIBLE else View.INVISIBLE
    head.setFacing(facing)
    val restart = phase == "talking" && shownPhase == "talking" && phrase != shownPhrase
    head.setPhase(phase, restart)
    shownPhase = phase
    shownPhrase = phrase
  }

  /** Una sola vez y nunca después de release (Head3dView ya lo asegura para sus fallas). Sin otra cara. */
  private fun fail(code: String) {
    if (failed || released) return
    failed = true
    Log.w(TAG, "Cabeza 3D no disponible: $code")
    main.removeCallbacks(flush)
    head.release()
    head.visibility = View.GONE
    onUnavailable(mapOf("reason" to code))
  }
}
