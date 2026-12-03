package expo.modules.mundocompanion

import org.junit.Assert.*
import org.junit.Test

class AppMatchTest {
  private val phone = listOf(
    LaunchableApp("YouTube", "com.google.android.youtube"),
    LaunchableApp("YouTube Music", "com.google.android.apps.youtube.music"),
    LaunchableApp("WhatsApp", "com.whatsapp"),
    LaunchableApp("WhatsApp Business", "com.whatsapp.w4b"),
    LaunchableApp("Cámara", "com.sec.android.app.camera"),
    LaunchableApp("Google", "com.google.android.googlequicksearchbox"),
    LaunchableApp("Google Maps", "com.google.android.apps.maps"),
    LaunchableApp("Play Store", "com.android.vending"),
    LaunchableApp("Mensajes", "com.samsung.android.messaging"),
    LaunchableApp("Mensajes", "com.google.android.apps.messaging"),
  )

  @Test fun opensTheAppByItsNameAsThePersonSaysIt() {
    assertEquals("com.google.android.youtube", AppMatch.choose("YouTube", phone).app?.packageName)
    assertEquals("com.google.android.youtube", AppMatch.choose("youtube", phone).app?.packageName)
    assertEquals("com.google.android.youtube", AppMatch.choose("You Tube", phone).app?.packageName)
    assertEquals("com.sec.android.app.camera", AppMatch.choose("la cámara", phone).app?.packageName)
    assertEquals("com.sec.android.app.camera", AppMatch.choose("la app de la camara", phone).app?.packageName)
    assertEquals("com.whatsapp", AppMatch.choose("WhatsApp", phone).app?.packageName)
    assertEquals("com.google.android.googlequicksearchbox", AppMatch.choose("Google", phone).app?.packageName)
    assertEquals("com.google.android.apps.maps", AppMatch.choose("Maps", phone).app?.packageName)
    assertEquals("com.android.vending", AppMatch.choose("play store", phone).app?.packageName)
  }

  @Test fun aTieReturnsTheNamesInsteadOfGuessing() {
    val tie = AppMatch.choose("Mensajes", phone)
    assertEquals(AppMatchKind.AMBIGUOUS, tie.kind)
    assertNull(tie.app)
    assertEquals(listOf("Mensajes"), tie.names)
  }

  @Test fun aNearNameIsSuggestedButNeverOpened() {
    val near = AppMatch.choose("Whatsap", phone)
    assertEquals(AppMatchKind.NOT_FOUND, near.kind)
    assertTrue("WhatsApp" in near.names)
    val missing = AppMatch.choose("Yape", phone)
    assertEquals(AppMatchKind.NOT_FOUND, missing.kind)
    assertTrue(missing.names.isEmpty())
    assertEquals(AppMatchKind.NOT_FOUND, AppMatch.choose("la app", phone).kind)
    assertTrue(AppMatch.choose("Facebook", phone).names.size <= 5)
  }

  @Test fun theDropTargetCatchesTheFaceNearItsCentre() {
    assertTrue(CompanionDrop.over(540, 2200, 540, 2200, 80))
    assertTrue(CompanionDrop.over(600, 2150, 540, 2200, 80))
    assertFalse(CompanionDrop.over(540, 1800, 540, 2200, 80))
    assertFalse(CompanionDrop.over(540, 2200, 540, 2200, 0))
  }
}
