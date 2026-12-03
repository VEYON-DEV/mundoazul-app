package expo.modules.mundocompanion

import expo.modules.mundocompanion.render3d.HeadPacket
import java.util.Base64

/** Validated geometry only: constructed before any foreground service or GPU allocation. */
internal class CompanionHead private constructor(val packet: HeadPacket) {
  val contentRevision get() = packet.contentRevision
  fun sameContent(other: CompanionHead): Boolean = packet.sameAs(other.packet)

  companion object {
    val MAX_BASE64 = HeadPacket.MAX_BASE64
    private val revisionPattern = Regex("[a-f0-9]{8}-[a-f0-9]{1,8}")
    fun decode(revision: String, encoded: String): CompanionHead {
      require(revision.matches(revisionPattern)) { "head-revision-invalid" }
      require(encoded.length in 1..MAX_BASE64) { "head-payload-size" }
      val bytes = Base64.getDecoder().decode(encoded)
      val packet = HeadPacket.parse(bytes)
      require(packet.revision == revision) { "head-revision-mismatch" }
      // Content identity is computed once by the packet parser; the compact revision is only a transport hint.
      return CompanionHead(packet)
    }
  }
}
