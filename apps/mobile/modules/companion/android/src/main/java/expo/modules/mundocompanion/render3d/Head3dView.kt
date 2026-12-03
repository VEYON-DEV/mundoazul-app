package expo.modules.mundocompanion.render3d

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.SurfaceTexture
import android.os.Build
import android.view.TextureView
import android.view.View

/**
 * La cabeza 3D viva de tu personaje para la ventana sobre otras apps. Es un
 * TextureView transparente: se compone como cualquier vista (recorte, alfa y
 * animaciones del contenedor siguen valiendo). Solo usa la GPU mientras se ve:
 * oculta (ella, un contenedor o la ventana) o sin ventana suelta contexto,
 * buffers e hilo y conserva la cabeza en memoria; al verse otra vez se arma de
 * nuevo con esa misma cabeza y entra al momento actual. No es táctil ni la lee
 * TalkBack: el contenedor de la cara ya dice qué hace. Si el teléfono no puede
 * dibujarla, avisa una sola vez (onUnavailable) para ofrecer volver a
 * MundoAzul; nunca muestra otra cara. Solo desde el hilo principal.
 */
class Head3dView(context: Context, onUnavailable: (String) -> Unit) :
  TextureView(context), TextureView.SurfaceTextureListener {
  private var phase = "idle"
  private var facing = 1
  private val life = HeadLifecycle<SurfaceTexture>(
    start = { surface, width, height, fail -> HeadRenderer(surface, width, height, fail) },
    releaseSurface = SurfaceTexture::release,
    state = { state(false) },
    onUnavailable = onUnavailable,
  )

  init {
    isOpaque = false
    surfaceTextureListener = this
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    isClickable = false
    isFocusable = false
  }

  /** La cabeza de este personaje; solo los mismos bytes exactos no se vuelven a subir. */
  fun setHead(next: HeadPacket) = life.setPacket(next)

  /** `restart` renueva el tope del mismo momento (una frase nueva mientras habla). */
  fun setPhase(next: String, restart: Boolean = false) {
    if (life.stopped || (next == phase && !restart)) return
    phase = next
    life.update(state(restart))
  }

  /** 1 mira hacia la derecha de la pantalla, -1 hacia la izquierda: hacia el centro. */
  fun setFacing(next: Int) {
    val value = if (next < 0) -1 else 1
    if (life.stopped || value == facing) return
    facing = value
    life.update(state(false))
  }

  /** Al detener el acompañamiento: deja de dibujar, suelta GPU e hilo y no vuelve a avisar; idempotente. */
  fun release() = life.stop()

  override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) =
    life.surfaceAvailable(surface, width, height)

  /** La vista, un contenedor o la ventana se ocultan o se muestran (API 24, el mínimo de la app). */
  override fun onVisibilityAggregated(isVisible: Boolean) {
    super.onVisibilityAggregated(isVisible)
    life.setShown(isVisible)
  }

  override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) = life.resize(width, height)

  override fun onSurfaceTextureDestroyed(surface: SurfaceTexture) = life.surfaceDestroyed(surface)

  override fun onSurfaceTextureUpdated(surface: SurfaceTexture) = Unit

  /** «Quitar animaciones» del sistema: pose final en un solo cuadro. */
  private fun state(restart: Boolean) =
    HeadState(phase, restart, facing, still = Build.VERSION.SDK_INT >= 26 && !ValueAnimator.areAnimatorsEnabled())
}

/** Lo que la vista pide a un dibujante, siempre desde el hilo principal. */
internal interface HeadDrawer {
  fun setPacket(next: HeadPacket)
  fun setState(next: HeadState)
  fun resize(width: Int, height: Int)

  /** Suelta GPU e hilo; `done` llega una vez al hilo principal cuando ya no tiene superficie EGL. */
  fun retire(done: () -> Unit)
}

/**
 * Cuándo existe un dibujante: solo con superficie, a la vista y sin detener. Ocultar lo retira entero
 * (contexto, buffers e hilo) y conserva la cabeza en CPU; mostrar arma otro con esa cabeza, pero nunca
 * antes de que el anterior suelte su superficie EGL: dos no se conectan a la misma superficie. Si la
 * vista entrega la superficie del que se retira, se suelta cuando él termina. Una falla se avisa una sola
 * vez, solo si viene del dibujante vigente, y nunca después de stop(). Solo desde el hilo principal.
 */
internal class HeadLifecycle<S : Any>(
  private val start: (surface: S, width: Int, height: Int, fail: (String) -> Unit) -> HeadDrawer,
  private val releaseSurface: (S) -> Unit,
  private val state: () -> HeadState,
  private val onUnavailable: (String) -> Unit,
) {
  var stopped = false
    private set
  private var packet: HeadPacket? = null
  private var surface: S? = null
  private var width = 0
  private var height = 0
  private var shown = true
  private var drawer: HeadDrawer? = null
  private var drawnOn: S? = null
  private var generation = 0

  // El dibujante que se retira, su superficie hasta que la suelte y si la vista ya la entregó.
  private var leaving: S? = null
  private var orphan = false

  fun setPacket(next: HeadPacket) {
    if (stopped || packet?.sameAs(next) == true) return
    packet = next
    drawer?.setPacket(next)
  }

  fun update(next: HeadState) {
    if (!stopped) drawer?.setState(next)
  }

  fun setShown(next: Boolean) {
    shown = next
    sync()
  }

  fun surfaceAvailable(next: S, width: Int, height: Int) {
    surface = next
    this.width = width
    this.height = height
    sync()
  }

  fun resize(width: Int, height: Int) {
    this.width = width
    this.height = height
    drawer?.resize(width, height)
  }

  /** true: la vista la suelta ya; false: la suelta el dibujante que se va, cuando termina con ella. */
  fun surfaceDestroyed(gone: S): Boolean {
    surface = null
    retire()
    if (leaving !== gone) return true
    orphan = true
    return false
  }

  fun stop() {
    stopped = true
    packet = null
    retire()
  }

  private fun sync() {
    if (stopped || !shown) return retire()
    val target = surface ?: return
    if (drawer != null || leaving != null) return
    val id = ++generation
    drawnOn = target
    drawer = start(target, width, height) { code -> fail(id, code) }.also { d ->
      packet?.let(d::setPacket)
      d.setState(state())
    }
  }

  private fun retire() {
    val d = drawer ?: return
    val on = drawnOn
    drawer = null
    drawnOn = null
    leaving = on
    d.retire {
      if (orphan && on != null) releaseSurface(on)
      leaving = null
      orphan = false
      sync()
    }
  }

  private fun fail(id: Int, code: String) {
    if (stopped || id != generation || drawer == null) return
    stop()
    onUnavailable(code)
  }
}
