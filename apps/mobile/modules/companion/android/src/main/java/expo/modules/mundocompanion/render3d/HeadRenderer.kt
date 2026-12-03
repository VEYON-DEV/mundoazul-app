package expo.modules.mundocompanion.render3d

import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.view.Choreographer

/** Lo que el dibujante necesita saber además de la cabeza: momento, hacia dónde mira y si hay animaciones. */
internal data class HeadState(val phase: String, val restart: Boolean, val facing: Int, val still: Boolean)

/**
 * Dibuja una cabeza en su propio hilo con OpenGL ES 3.0 sobre la superficie de
 * un TextureView transparente, mientras se ve. Solo dibuja al cambiar algo o
 * mientras el momento se mueve, a su tope de cuadros; quieta, no pide más
 * vsyncs. retire() suelta buffers, contexto y superficie EGL, avisa y termina el
 * hilo; la SurfaceTexture no es suya. Una falla de EGL/GL se informa una sola
 * vez con un código fijo; no reintenta en bucle. Quien la creó descarta avisos
 * que lleguen después de retirarla. Los métodos públicos, desde el hilo principal.
 */
internal class HeadRenderer(
  private val surface: SurfaceTexture,
  width: Int,
  height: Int,
  private val onUnavailable: (String) -> Unit,
) : HeadDrawer {
  private val thread = HandlerThread("MundoAzulHead3d").apply { start() }
  private val handler = Handler(thread.looper)
  private val main = Handler(Looper.getMainLooper())
  private var retired = false

  // Desde aquí, solo en el hilo de dibujo.
  private var width = width
  private var height = height
  private var egl: Egl? = null
  private var gl: HeadGl? = null
  private var packet: HeadPacket? = null
  private var uploaded = false
  private var animator: HeadAnimator? = null
  private var state = HeadState("idle", false, 1, false)
  private val pacer = FramePacer()
  private var dirty = false
  private var scheduled = false
  private var failed = false
  private var recovered = false
  private val model = FloatArray(16)
  private val viewProjection = FloatArray(16)
  private val vsync = Choreographer.FrameCallback { onVsync(it) }

  init {
    handler.post { setup() }
  }

  override fun setPacket(next: HeadPacket) = post {
    if (packet?.sameAs(next) == true) return@post
    packet = next
    uploaded = false
    animator = HeadAnimator(next.motion).also { apply(it, state.copy(restart = false)) }
    invalidate()
  }

  override fun setState(next: HeadState) = post {
    state = next
    animator?.let { if (apply(it, next)) invalidate() }
  }

  override fun resize(width: Int, height: Int) = post {
    this.width = width
    this.height = height
    invalidate()
  }

  /** Lo pendiente corre antes; después ya no queda superficie EGL sobre la SurfaceTexture y se puede armar otro. */
  override fun retire(done: () -> Unit) {
    if (retired) return
    retired = true
    handler.post {
      teardown()
      main.post(done)
      thread.quitSafely()
    }
  }

  private fun post(block: () -> Unit) {
    if (!retired) handler.post(block)
  }

  private fun apply(a: HeadAnimator, s: HeadState): Boolean {
    a.facing = s.facing
    a.still = s.still
    return a.setPhase(s.phase, now(), s.restart)
  }

  private fun setup() {
    if (failed) return
    egl = Egl.create(surface) ?: return fail("egl_unavailable")
    gl = HeadGl.create() ?: return fail("gl_program")
    uploaded = false
    invalidate()
  }

  private fun invalidate() {
    dirty = true
    if (scheduled || gl == null || failed) return
    scheduled = true
    Choreographer.getInstance().postFrameCallback(vsync)
  }

  private fun cancelVsync() {
    if (scheduled) Choreographer.getInstance().removeFrameCallback(vsync)
    scheduled = false
  }

  private fun onVsync(frameNanos: Long) {
    scheduled = false
    val gl = gl ?: return
    val egl = egl ?: return
    val packet = packet
    val a = animator
    if (packet == null || a == null) {
      // Sin cabeza todavía: queda transparente, nunca otra cara.
      if (dirty) draw(gl, egl, null, 0.0)
      dirty = false
      return
    }
    if (!uploaded) {
      gl.upload(packet)
      uploaded = true
    }
    val nowMs = frameNanos / 1_000_000.0
    val moving = a.animating(nowMs)
    if (dirty || !moving || pacer.due(frameNanos, a.fps)) {
      if (!draw(gl, egl, a, nowMs)) return
      pacer.mark(frameNanos)
    }
    dirty = false
    if (moving) {
      scheduled = true
      Choreographer.getInstance().postFrameCallback(vsync)
    }
  }

  private fun draw(gl: HeadGl, egl: Egl, a: HeadAnimator?, nowMs: Double): Boolean {
    val p = packet
    val ok = if (a == null || p == null) {
      gl.draw(model, viewProjection, width, height)
    } else {
      HeadMath.model(a.pose(nowMs), p.pivot, model)
      HeadMath.viewProjection(p.camera, width.coerceAtLeast(1).toDouble() / height.coerceAtLeast(1), viewProjection)
      gl.draw(model, viewProjection, width, height)
    }
    if (ok && egl.swap()) {
      recovered = false
      return true
    }
    // Contexto perdido (por ejemplo, tras apagar la pantalla): se rearma una sola vez.
    teardown()
    if (recovered) {
      fail("egl_lost")
      return false
    }
    recovered = true
    setup()
    return false
  }

  private fun teardown() {
    cancelVsync()
    egl?.let {
      if (it.current()) gl?.delete()
      it.destroy()
    }
    gl = null
    egl = null
    uploaded = false
  }

  private fun fail(code: String) {
    if (failed) return
    failed = true
    teardown()
    main.post { onUnavailable(code) }
  }

  private fun now() = System.nanoTime() / 1_000_000.0
}

/** Pantalla, configuración, contexto y superficie EGL propios; nunca termina la pantalla EGL (la comparte el proceso). */
private class Egl(private val display: EGLDisplay, private val context: EGLContext, private val surface: EGLSurface) {
  fun current() = EGL14.eglMakeCurrent(display, surface, surface, context)
  fun swap() = EGL14.eglSwapBuffers(display, surface)

  fun destroy() {
    EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
    EGL14.eglDestroySurface(display, surface)
    EGL14.eglDestroyContext(display, context)
    EGL14.eglReleaseThread()
  }

  companion object {
    fun create(target: SurfaceTexture): Egl? {
      val display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
      if (display == EGL14.EGL_NO_DISPLAY || !EGL14.eglInitialize(display, IntArray(1), 0, IntArray(1), 0)) return null
      // Bordes suaves con 4 muestras si el teléfono las da; profundidad de 24 bits (los ojos y la boca
      // van a 2 mm de la cara). Si no, lo más cercano que haya.
      val config = choose(display, samples = 4, depth = 24) ?: choose(display, samples = 0, depth = 24) ?: choose(display, samples = 0, depth = 16) ?: return null
      val context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0)
      if (context == null || context == EGL14.EGL_NO_CONTEXT) return null
      val surface = try {
        EGL14.eglCreateWindowSurface(display, config, target, intArrayOf(EGL14.EGL_NONE), 0)
      } catch (_: IllegalArgumentException) {
        null
      }
      if (surface == null || surface == EGL14.EGL_NO_SURFACE) {
        EGL14.eglDestroyContext(display, context)
        return null
      }
      val egl = Egl(display, context, surface)
      if (!egl.current()) {
        egl.destroy()
        return null
      }
      return egl
    }

    private fun choose(display: EGLDisplay, samples: Int, depth: Int): EGLConfig? {
      val attributes = intArrayOf(
        EGL14.EGL_RENDERABLE_TYPE, EGLExt.EGL_OPENGL_ES3_BIT_KHR,
        EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT,
        EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
        EGL14.EGL_DEPTH_SIZE, depth,
        EGL14.EGL_SAMPLE_BUFFERS, if (samples > 0) 1 else 0, EGL14.EGL_SAMPLES, samples,
        EGL14.EGL_NONE,
      )
      val configs = arrayOfNulls<EGLConfig>(1)
      val count = IntArray(1)
      if (!EGL14.eglChooseConfig(display, attributes, 0, configs, 0, 1, count, 0) || count[0] == 0) return null
      return configs[0]
    }
  }
}
