package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class CaptureGrantRegistryTest {
  @Test fun onlyCanonicalLiveOwnerCanAcquireAndASecondCaptureCannotStealIt() {
    val registry = CaptureGrantRegistry { id, _ -> id == "current" }
    assertThrows(IllegalStateException::class.java) { registry.acquire("stale", 1) {} }
    registry.acquire("current", 1) {}
    assertThrows(IllegalStateException::class.java) { registry.acquire("current", 1) {} }
    assertTrue(registry.valid("current", 1)); assertFalse(registry.valid("stale", 1))
  }
  @Test fun stoppingRevokesOnceAndStaleReleaseCannotClearANewGrant() {
    var cancelled = 0
    val registry = CaptureGrantRegistry { _, _ -> true }
    val first = registry.acquire("first", 1) { cancelled++ }
    registry.revoke("other"); assertEquals(0, cancelled)
    registry.revoke("first"); registry.revoke("first"); assertEquals(1, cancelled)
    assertThrows(IllegalStateException::class.java) { registry.acquire("second", 1) {} }
    first.close()
    registry.acquire("second", 1) {}; first.close()
    assertTrue(registry.valid("second", 1)); assertFalse(registry.valid("first", 1))
  }
  @Test fun aCancelledIntentCannotReacquireAfterTheNativeRevocation() {
    var epoch = 4L
    val registry = CaptureGrantRegistry { id, requested -> id == "same-session" && requested == epoch }
    val old = registry.acquire("same-session", 4) {}
    epoch = 5
    registry.revoke("same-session")
    // This is the queued start sent to native before hold_cancel reached JS.
    assertThrows(IllegalStateException::class.java) { registry.acquire("same-session", 4) {} }
    old.close()
    registry.acquire("same-session", 5) {}
    assertFalse(registry.valid("same-session", 4))
    assertTrue(registry.valid("same-session", 5))
  }
  @Test fun expiryIsReadFromCanonicalAuthorityAndReleaseDoesNotCancelCompletedAudio() {
    var live = true; var cancelled = false
    val registry = CaptureGrantRegistry { _, _ -> live }
    val grant = registry.acquire("owner", 1) { cancelled = true }
    live = false; assertFalse(registry.valid("owner", 1))
    grant.close(); assertFalse(cancelled)
    registry.revoke("owner"); assertFalse(cancelled)
  }
  @Test fun detectorCannotBeMistakenForATurnAndReleasePrecedesHandoff() {
    val registry = CaptureGrantRegistry { _, _ -> true }
    val detector = registry.acquire("owner", 1, CaptureGrantRegistry.Kind.DETECTOR) {
      assertThrows(IllegalStateException::class.java) { registry.acquire("owner", 1) {} }
      assertFalse(registry.valid("owner", 1, CaptureGrantRegistry.Kind.DETECTOR))
    }
    assertFalse(registry.valid("owner", 1))
    assertTrue(registry.valid("owner", 1, CaptureGrantRegistry.Kind.DETECTOR))
    registry.revoke("owner")
    detector.close()
    registry.acquire("owner", 1) {}
    detector.close(); assertTrue(registry.valid("owner", 1))
  }
  @Test fun failedPhysicalReleaseKeepsTheGrantOccupiedUntilItsOwnerActuallyClosesIt() {
    val registry = CaptureGrantRegistry { _, _ -> true }
    val grant = registry.acquire("owner", 1) { error("still-stopping") }
    registry.revoke("owner")
    assertThrows(IllegalStateException::class.java) { registry.acquire("owner", 1) {} }
    grant.close(); registry.acquire("owner", 1) {}
    assertTrue(registry.valid("owner", 1))
  }
  @Test fun cancellationCanBeQueuedWithoutFreeingThePhysicalSlotOrBlockingTheCaller() {
    val queued = ArrayList<() -> Unit>()
    val registry = CaptureGrantRegistry({ queued.add(it) }) { _, _ -> true }
    var cancelled = false
    val grant = registry.acquire("owner", 1) { cancelled = true }
    registry.revoke("owner"); assertFalse(cancelled); assertFalse(registry.valid("owner", 1))
    assertThrows(IllegalStateException::class.java) { registry.acquire("owner", 2) {} }
    queued.single().invoke(); assertTrue(cancelled)
    assertFalse(registry.idle()); grant.close(); assertTrue(registry.idle())
  }
  @Test fun foregroundAndDetectorShareTheSamePhysicalSlot() {
    val registry = CaptureGrantRegistry { _, _ -> true }
    val foreground = registry.acquireForeground("front") {}
    assertTrue(registry.validForeground("front"))
    assertThrows(IllegalStateException::class.java) { registry.acquire("owner", 1, CaptureGrantRegistry.Kind.DETECTOR) {} }
    foreground.close(); registry.acquire("owner", 1, CaptureGrantRegistry.Kind.DETECTOR) {}
    assertThrows(IllegalStateException::class.java) { registry.acquireForeground("front") {} }
  }
  @Test fun theInAppReaderHoldsTheMicrophoneOnlyUntilItLetsGo() {
    val registry = CaptureGrantRegistry { _, _ -> true }
    val reader = registry.acquireAppDetector("app-wake") {}
    // Un dictado no le quita el micrófono a la fuerza: primero el lector lo suelta (AppWake.yieldMicrophone).
    assertThrows(IllegalStateException::class.java) { registry.acquireForeground("turn") {} }
    assertFalse(registry.validForeground("app-wake")); assertFalse(registry.valid("app-wake", 0))
    reader.close()
    val turn = registry.acquireForeground("turn") {}
    assertTrue(registry.validForeground("turn"))
    assertThrows(IllegalStateException::class.java) { registry.acquireAppDetector("app-wake") {} }
    turn.close(); registry.acquireAppDetector("app-wake") {}
  }
}
