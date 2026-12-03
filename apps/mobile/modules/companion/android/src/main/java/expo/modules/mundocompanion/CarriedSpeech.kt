package expo.modules.mundocompanion

/**
 * One pending phrase said with the wake word, held in RAM only until the turn it opened takes it. Expires after
 * [ttlMs]; replaced, dropped or taken, the bytes are zeroed. Never logged, stored or sent anywhere by itself.
 */
internal class CarriedSpeech(private val ttlMs: Long, private val now: () -> Long, private val later: (Runnable) -> Unit) {
  private class Entry(val session: String, val epoch: Long, val pcm: ByteArray, val at: Long)
  private var entry: Entry? = null

  @Synchronized fun put(session: String, epoch: Long, pcm: ByteArray) {
    drop()
    val next = Entry(session, epoch, pcm, now())
    entry = next
    later(Runnable { synchronized(this) { if (entry === next) drop() } })
  }
  @Synchronized fun take(session: String, epoch: Long): ByteArray? {
    val current = entry ?: return null
    entry = null
    if (current.session == session && current.epoch == epoch && now() - current.at <= ttlMs) return current.pcm
    current.pcm.fill(0)
    return null
  }
  @Synchronized fun drop() { entry?.pcm?.fill(0); entry = null }
}
