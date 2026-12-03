package expo.modules.mundocompanion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ObservedWindowPolicyTest {
  private data class W(val name: String, val active: Boolean = false, val focused: Boolean = false, val layer: Int = 0, val ours: Boolean = false)
  private fun pick(vararg apps: W) = ObservedWindowPolicy.pick(apps.toList(), { it.active || it.focused }, { it.layer }, { it.ours })?.name

  @Test fun theActiveAppWins() {
    assertEquals("whatsapp", pick(W("launcher", layer = 1), W("whatsapp", active = true, layer = 2)))
    assertEquals("whatsapp", pick(W("whatsapp", focused = true, layer = 1), W("otra", layer = 5)))
  }

  @Test fun touchingTheFloatingFaceStillLooksAtTheAppBehindIt() {
    // Nada activo ni enfocado: el foco quedó en la cara flotante (no es una app). Antes: «no_window».
    assertEquals("whatsapp", pick(W("launcher", layer = 1), W("whatsapp", layer = 3)))
  }

  @Test fun neverFallsBackToMundoAzulItself() {
    assertEquals("whatsapp", pick(W("whatsapp", layer = 1), W("mundoazul", layer = 9, ours = true)))
    assertNull(pick(W("mundoazul", layer = 9, ours = true)))
    assertNull(pick())
  }
}
