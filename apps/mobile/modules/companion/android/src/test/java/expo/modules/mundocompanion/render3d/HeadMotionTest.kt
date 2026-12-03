package expo.modules.mundocompanion.render3d

import kotlin.math.abs
import org.junit.Assert.*
import org.junit.Test

class HeadMotionTest {
  // La tabla de head-motion.ts (HEAD_MOTION), como llega en el paquete.
  private val motion = mapOf(
    "idle" to PhaseMotion(30f, 0f, 450f, 0f, 0.1f, 0f, 0f, 0f, 0f, 0f, 0f),
    "listening" to PhaseMotion(30f, 1800f, 300f, 0.07f, 0.15f, 0.05f, 0.03f, 0f, 0.015f, 0.006f, 0.9f),
    "thinking" to PhaseMotion(24f, 6000f, 500f, -0.09f, -0.06f, 0.08f, 0f, 0.06f, 0.02f, 0f, 0.3f),
    "talking" to PhaseMotion(30f, 45_000f, 250f, 0.02f, 0.12f, 0f, 0.05f, 0.02f, 0.015f, 0.01f, 2.2f),
    "error" to PhaseMotion(30f, 800f, 250f, 0.05f, 0f, 0f, 0f, 0.12f, 0f, 0f, 3f),
  )

  /** El mismo bucle que HeadRenderer.onVsync: primero, al ritmo del tope y uno final quieto. */
  private fun frames(phase: String, still: Boolean): Int {
    val a = HeadAnimator(motion).apply { this.still = still }
    a.setPhase(phase, 0.0, restart = true)
    val pacer = FramePacer()
    var frames = 0
    var dirty = true
    var frame = 0L
    while (true) {
      val now = frame / 1_000_000.0
      val moving = a.animating(now)
      if (dirty || !moving || pacer.due(frame, a.fps)) {
        frames++
        pacer.mark(frame)
      }
      dirty = false
      if (!moving) return frames
      frame += 16_666_667L
      check(frame < 200_000_000_000L) { "$phase no se detiene" }
    }
  }

  @Test fun everyPhaseStopsDrawingWithinItsFrameBudget() {
    for ((phase, m) in motion) {
      val budget = Math.ceil(m.fps * maxOf(m.settleMs, m.holdMs) / 1000.0).toInt() + 2
      val drawn = frames(phase, still = false)
      assertTrue("$phase dibujó $drawn > $budget", drawn <= budget)
    }
    assertTrue(frames("idle", still = false) <= 16)
  }

  @Test fun reducedMotionDrawsOneFramePerChangeAtTheFinalPose() {
    for (phase in motion.keys) assertEquals(1, frames(phase, still = true))
    val a = HeadAnimator(motion).apply { still = true }
    a.setPhase("listening", 0.0, restart = false)
    val p = a.pose(0.0)
    assertEquals(0.07, p.pitch, 1e-6)
    assertEquals(0.15, p.yaw, 1e-6)
    assertEquals(-0.05, p.roll, 1e-6)
  }

  @Test fun samePhaseIsANoOpUnlessRestarted() {
    val a = HeadAnimator(motion)
    assertTrue(a.setPhase("talking", 0.0, restart = false))
    assertFalse(a.setPhase("talking", 1000.0, restart = false))
    assertTrue(a.setPhase("talking", 1000.0, restart = true))
    assertFalse(a.animating(1000.0 + 45_000))
    assertTrue(a.setPhase("unknown", 50_000.0, restart = false))
    assertEquals("idle", a.phase)
  }

  @Test fun phaseChangeStartsFromTheCurrentPoseWithoutJumping() {
    val a = HeadAnimator(motion)
    a.setPhase("thinking", 0.0, restart = false)
    val before = a.pose(2000.0)
    a.setPhase("listening", 2000.0, restart = false)
    val after = a.pose(2000.0)
    assertEquals(before.pitch, after.pitch, 1e-9)
    assertEquals(before.yaw, after.yaw, 1e-9)
    assertEquals(before.roll, after.roll, 1e-9)
  }

  @Test fun facingMirrorsYawAndRoll() {
    val right = HeadMotion.poseAt(motion.getValue("listening"), HeadPose.REST, 5000.0, 1, false)
    val left = HeadMotion.poseAt(motion.getValue("listening"), HeadPose.REST, 5000.0, -1, false)
    assertEquals(right.yaw, -left.yaw, 1e-9)
    assertEquals(right.roll, -left.roll, 1e-9)
  }

  @Test fun modelMatrixIsARigidTurnAboutTheNeck() {
    val out = FloatArray(16)
    val pivot = floatArrayOf(0f, 0.02f, 0f)
    HeadMath.model(HeadPose(0.2, -0.3, 0.1, 0.0), pivot, out)
    // El cuello no se mueve y las columnas de giro son unitarias.
    val x = out[0] * pivot[0] + out[4] * pivot[1] + out[8] * pivot[2] + out[12]
    val y = out[1] * pivot[0] + out[5] * pivot[1] + out[9] * pivot[2] + out[13]
    assertEquals(0f, x, 1e-6f)
    assertEquals(0.02f, y, 1e-6f)
    for (c in 0 until 3) assertEquals(1.0, Math.sqrt((0 until 3).sumOf { (out[c * 4 + it] * out[c * 4 + it]).toDouble() }), 1e-6)
  }

  @Test fun viewProjectionPutsTheTargetAtTheCenter() {
    val camera = HeadCamera(28f, floatArrayOf(0.2f, 0.3f, 2f), floatArrayOf(0f, 0.2f, 0f), 0.5f, 4f)
    val out = FloatArray(16)
    HeadMath.viewProjection(camera, 1.0, out)
    val t = camera.target
    val cx = out[0] * t[0] + out[4] * t[1] + out[8] * t[2] + out[12]
    val cy = out[1] * t[0] + out[5] * t[1] + out[9] * t[2] + out[13]
    val w = out[3] * t[0] + out[7] * t[1] + out[11] * t[2] + out[15]
    assertTrue(abs(cx / w) < 1e-6 && abs(cy / w) < 1e-6)
  }
}
