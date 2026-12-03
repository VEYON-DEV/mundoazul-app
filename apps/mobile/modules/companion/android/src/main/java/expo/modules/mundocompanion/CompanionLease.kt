package expo.modules.mundocompanion

/** A dead JS runtime cannot renew the microphone session after its deadline. */
internal class CompanionLease(val sessionId: String, now: Long) {
  @Volatile private var deadline = now + 30_000
  @Volatile private var closed = false
  fun valid(now: Long) = !closed && now < deadline
  fun renew(id: String, now: Long): Boolean {
    if (id != sessionId || !valid(now)) return false
    deadline = now + 30_000
    return true
  }
  fun close() { closed = true }
}
