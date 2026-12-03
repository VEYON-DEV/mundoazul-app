package expo.modules.mundocompanion

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/** A system-selected assistant gesture opens the app; it never starts capture or grants permissions. */
class CompanionAssistActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
    }
    finish()
  }
}
