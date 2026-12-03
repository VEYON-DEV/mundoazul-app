package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class CompanionLeaseTest {
  @Test fun staleHeartbeatCannotReviveExpiredOrReplacedSession() {
    val lease = CompanionLease("current", 100)
    assertFalse(lease.renew("old", 200))
    assertFalse(lease.valid(30_100))
    assertFalse(lease.renew("current", 30_101))
  }

  @Test fun pulseExtendsOnlyCurrentLiveSessionAndCloseIsFinal() {
    val lease = CompanionLease("current", 0)
    assertTrue(lease.renew("current", 10_000))
    assertTrue(lease.valid(35_000))
    lease.close()
    assertFalse(lease.renew("current", 35_001))
    assertFalse(lease.valid(35_001))
  }
}
