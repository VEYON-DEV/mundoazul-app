package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class WakePolicyTest {
  @Test fun cancelledOrHiddenTurnRearmsEvenAfterServiceEpochChanges() {
    var now = 0L; val policy = WakePolicy { now }; policy.enable(true)
    policy.prepare(4) {}; assertFalse(policy.canDetect())
    policy.finish(4); now = 1001; assertTrue(policy.canDetect())
    policy.prepare(6) {}; policy.finish(4); assertFalse(policy.canDetect())
    policy.finish(6); now = 2002; assertTrue(policy.canDetect())
  }
  @Test fun failedPreparationOrTimeoutCannotLeaveATurnPending() {
    var now = 0L; val policy = WakePolicy { now }; policy.enable(true)
    assertThrows(IllegalStateException::class.java) { policy.prepare(1) { error("capture-stopping") } }
    now = 1001; assertTrue(policy.canDetect())
    policy.phase("talking"); assertTrue(policy.canDetect()); policy.phase("listening"); assertFalse(policy.canDetect()); policy.phase("idle"); assertTrue(policy.canDetect())
    // «No te escuché» se queda a la vista: el «hola» sigue llamándolo. Pensando, no.
    policy.phase("error"); assertTrue(policy.canDetect()); policy.phase("thinking"); assertFalse(policy.canDetect())
    policy.close(); policy.enable(true); assertFalse(policy.canDetect())
  }
  @Test fun inTheAppOnlyCallsWhenTheCharacterIsQuiet() {
    val policy = WakePolicy(WakePolicy.APP) { 0L }; policy.enable(true)
    assertTrue(policy.canDetect())
    for (phase in listOf("busy", "talking", "listening", "thinking")) { policy.phase(phase); assertFalse(phase, policy.canDetect()) }
    policy.phase("idle"); assertTrue(policy.canDetect())
  }
}
