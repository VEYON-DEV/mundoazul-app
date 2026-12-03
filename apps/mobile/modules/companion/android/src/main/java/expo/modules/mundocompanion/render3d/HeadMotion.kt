package expo.modules.mundocompanion.render3d

import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/*
 * Movimiento de la cabeza por momento, con la misma fórmula que
 * src/features/companion3d/head-motion.ts (la tabla llega en el paquete). Es una
 * cabeza rígida: asiente, gira y se ladea. Cada momento tiene tope de cuadros
 * por segundo y de duración; después queda quieta y no se dibuja más.
 */

class HeadPose(val pitch: Double, val yaw: Double, val roll: Double, val lift: Double) {
  companion object {
    val REST = HeadPose(0.0, 0.0, 0.0, 0.0)
  }
}

object HeadMotion {
  private const val FADE_IN_MS = 250.0
  private const val FADE_OUT_MS = 350.0

  fun animating(m: PhaseMotion, t: Double, still: Boolean) = !still && m.fps > 0f && t < max(m.settleMs, m.holdMs)

  /** La pose `t` ms después de entrar al momento, partiendo de `from`. facing 1 mira a la derecha de la pantalla. */
  fun poseAt(m: PhaseMotion, from: HeadPose, elapsed: Double, facing: Int, still: Boolean): HeadPose {
    // El vsync puede llevar una marca de tiempo apenas anterior al cambio de momento.
    val t = max(0.0, elapsed)
    val pitch = m.pitch.toDouble()
    val yaw = m.yaw.toDouble() * facing
    val roll = -m.roll.toDouble() * facing
    if (still) return HeadPose(pitch, yaw, roll, 0.0)
    val k = if (m.settleMs > 0f) 1 - Math.pow(1 - (t / m.settleMs).coerceIn(0.0, 1.0), 3.0) else 1.0
    var p = from.pitch + (pitch - from.pitch) * k
    var y = from.yaw + (yaw - from.yaw) * k
    var r = from.roll + (roll - from.roll) * k
    var l = from.lift * (1 - k)
    if (t < m.holdMs && m.hz > 0f) {
      val envelope = min(1.0, t / FADE_IN_MS) * min(1.0, (m.holdMs - t) / FADE_OUT_MS)
      val w = 2 * PI * m.hz * (t / 1000)
      p += m.pitchAmp * sin(w) * envelope
      y += m.yawAmp * sin(w + 1.3) * envelope
      r += m.rollAmp * sin(0.5 * w) * envelope
      l += m.lift * max(0.0, sin(w)) * envelope
    }
    return HeadPose(p, y, r, l)
  }
}

/** El momento actual y desde cuándo: un cambio parte de la pose en que estaba, nunca salta. */
class HeadAnimator(private val motion: Map<String, PhaseMotion>) {
  var phase = "idle"
    private set
  var facing = 1
  var still = false
  private var since = 0.0
  private var from = HeadPose.REST

  private val current get() = motion.getValue(phase)
  val fps get() = current.fps

  /** true si hace falta dibujar. `restart` renueva el tope del mismo momento (una frase nueva al hablar). */
  fun setPhase(next: String, nowMs: Double, restart: Boolean): Boolean {
    val target = if (next in motion) next else "idle"
    if (target == phase && !restart) return false
    from = pose(nowMs)
    phase = target
    since = nowMs
    return true
  }

  fun pose(nowMs: Double) = HeadMotion.poseAt(current, from, nowMs - since, facing, still)
  fun animating(nowMs: Double) = HeadMotion.animating(current, nowMs - since, still)
}

/** En cada vsync decide si toca dibujar: como mucho `fps` por segundo, con holgura para el temblor del vsync. */
class FramePacer {
  private var last = -1L

  fun due(frameNanos: Long, fps: Float): Boolean =
    last < 0 || fps <= 0f || frameNanos - last >= (1_000_000_000L / fps).toLong() - SLACK_NANOS

  fun mark(frameNanos: Long) {
    last = frameNanos
  }

  fun reset() {
    last = -1L
  }

  private companion object {
    const val SLACK_NANOS = 2_000_000L
  }
}

/** Matrices en columnas, como las de head-scene.ts y las que espera OpenGL. */
object HeadMath {
  /**
   * Si [viewProjection] puede mirar de `eye` a `target` con +Y arriba: separados y sin mirar en vertical.
   * Si no, la vista daría NaN y la cabeza quedaría transparente sin aviso; el paquete se rechaza antes.
   */
  fun canLook(eye: FloatArray, target: FloatArray): Boolean {
    val z = DoubleArray(3) { eye[it].toDouble() - target[it] }
    val distance = Math.sqrt(dot(z, z))
    if (distance < MIN_LOOK_DISTANCE) return false
    val side = cross(UP, z)
    return Math.sqrt(dot(side, side)) / distance >= MIN_LOOK_SIDE
  }

  /** Gira sobre el cuello (yaw, luego pitch, luego roll) y levanta `lift`. */
  fun model(pose: HeadPose, pivot: FloatArray, out: FloatArray) {
    val cy = Math.cos(pose.yaw)
    val sy = Math.sin(pose.yaw)
    val cx = Math.cos(pose.pitch)
    val sx = Math.sin(pose.pitch)
    val cz = Math.cos(pose.roll)
    val sz = Math.sin(pose.roll)
    val r = doubleArrayOf(
      cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
      cx * sz, cx * cz, -sx,
      -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
    )
    val (px, py, pz) = Triple(pivot[0].toDouble(), pivot[1].toDouble(), pivot[2].toDouble())
    val values = doubleArrayOf(
      r[0], r[3], r[6], 0.0,
      r[1], r[4], r[7], 0.0,
      r[2], r[5], r[8], 0.0,
      px - (r[0] * px + r[1] * py + r[2] * pz),
      py + pose.lift - (r[3] * px + r[4] * py + r[5] * pz),
      pz - (r[6] * px + r[7] * py + r[8] * pz),
      1.0,
    )
    for (i in 0 until 16) out[i] = values[i].toFloat()
  }

  /** Proyección × vista para un cuadro de `aspect` (ancho / alto). */
  fun viewProjection(camera: HeadCamera, aspect: Double, out: FloatArray) {
    val f = 1 / Math.tan(camera.fov * PI / 360)
    val n = camera.near.toDouble()
    val fa = camera.far.toDouble()
    val proj = doubleArrayOf(f / aspect, 0.0, 0.0, 0.0, 0.0, f, 0.0, 0.0, 0.0, 0.0, (fa + n) / (n - fa), -1.0, 0.0, 0.0, 2 * fa * n / (n - fa), 0.0)
    val eye = DoubleArray(3) { camera.eye[it].toDouble() }
    val z = normalize(DoubleArray(3) { eye[it] - camera.target[it] })
    val x = normalize(cross(UP, z))
    val y = cross(z, x)
    val view = doubleArrayOf(
      x[0], y[0], z[0], 0.0,
      x[1], y[1], z[1], 0.0,
      x[2], y[2], z[2], 0.0,
      -dot(x, eye), -dot(y, eye), -dot(z, eye), 1.0,
    )
    for (c in 0 until 4) {
      for (r in 0 until 4) {
        var sum = 0.0
        for (k in 0 until 4) sum += proj[k * 4 + r] * view[c * 4 + k]
        out[c * 4 + r] = sum.toFloat()
      }
    }
  }

  /** Lo más cerca que puede estar el ojo del objetivo (m) y del eje vertical (seno del ángulo con +Y). */
  private const val MIN_LOOK_DISTANCE = 1e-3
  private const val MIN_LOOK_SIDE = 1e-3
  private val UP = doubleArrayOf(0.0, 1.0, 0.0)
  private fun dot(a: DoubleArray, b: DoubleArray) = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  private fun cross(a: DoubleArray, b: DoubleArray) = doubleArrayOf(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
  private fun normalize(v: DoubleArray): DoubleArray {
    val l = Math.sqrt(dot(v, v))
    return doubleArrayOf(v[0] / l, v[1] / l, v[2] / l)
  }
}
