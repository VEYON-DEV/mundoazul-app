package expo.modules.mundocompanion

/** One microphone grant backed by the canonical service lease; no independent expiry or renewal. */
internal class CaptureGrantRegistry(
  private val cancel: ((() -> Unit) -> Unit) = { it() },
  private val allowed: (String, Long) -> Boolean,
) {
  enum class Kind { TURN, DETECTOR, FOREGROUND, APP_DETECTOR }
  private class Grant(val owner: String, val epoch: Long, val kind: Kind, val onRevoked: () -> Unit) { var revoking = false }
  private var current: Grant? = null

  @Synchronized fun acquire(owner: String, epoch: Long, kind: Kind = Kind.TURN, onRevoked: () -> Unit): AutoCloseable {
    check(allowed(owner, epoch)) { "capture-owner-required" }
    return install(owner, epoch, kind, onRevoked)
  }
  @Synchronized fun acquireForeground(owner: String, onRevoked: () -> Unit): AutoCloseable =
    install(owner, 0, Kind.FOREGROUND, onRevoked)
  /** The in-app wake reader: only while nothing else holds the microphone; a turn makes it yield first. */
  @Synchronized fun acquireAppDetector(owner: String, onRevoked: () -> Unit): AutoCloseable =
    install(owner, 0, Kind.APP_DETECTOR, onRevoked)
  private fun install(owner: String, epoch: Long, kind: Kind, onRevoked: () -> Unit): AutoCloseable {
    check(current == null) { "capture-busy" }
    val grant = Grant(owner, epoch, kind, onRevoked)
    current = grant
    return AutoCloseable { synchronized(this) { if (current === grant) current = null } }
  }
  @Synchronized fun idle() = current == null
  @Synchronized fun validForeground(owner: String) = current?.let {
    !it.revoking && it.owner == owner && it.kind == Kind.FOREGROUND
  } == true

  @Synchronized fun valid(owner: String, epoch: Long, kind: Kind = Kind.TURN): Boolean = current?.let {
    !it.revoking && it.owner == owner && it.epoch == epoch && it.kind == kind
  } == true && allowed(owner, epoch)

  fun revoke(owner: String) {
    val revoked = synchronized(this) {
      current?.takeIf { it.owner == owner && !it.revoking }?.also { it.revoking = true }
    }
    // Cancellation is a request. Only the physical owner's close releases the slot.
    if (revoked != null) runCatching { cancel { runCatching { revoked.onRevoked() } } }
  }
}
