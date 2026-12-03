package expo.modules.mundocompanion

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import expo.modules.mundocompanion.CompanionPalette.AZUL_HONDO
import expo.modules.mundocompanion.CompanionPalette.AZUL_SUAVE
import expo.modules.mundocompanion.CompanionPalette.ERROR
import expo.modules.mundocompanion.CompanionPalette.ERROR_SOFT
import expo.modules.mundocompanion.CompanionPalette.INK
import expo.modules.mundocompanion.CompanionPalette.LINE
import expo.modules.mundocompanion.CompanionPalette.PAPER
import expo.modules.mundocompanion.CompanionPalette.PRESS

/** Opciones: 48 dp de toque con un círculo de 40; así queda a 8 dp de la cara. */
private const val OPTIONS_INSET = 4

private const val UNAVAILABLE = "No puedo mostrar a tu personaje aquí."

/**
 * Lo que la ventana dice y ofrece junto a la cara: el globo (aviso, frase
 * corta, Detener y MundoAzul) y el botón Opciones que lo abre. No sabe dónde
 * está la ventana; CompanionOverlay lo acomoda. Solo desde el hilo principal.
 */
internal class CompanionBubble(private val ui: Context, act: (String) -> Unit, toggle: () -> Unit) {
  private val density = ui.resources.displayMetrics.density

  private val status = text(16f, ERROR, bold = true).apply {
    // Ya lo dice la cara al lector de pantalla (sin cabeza, se anuncia aquí: ver render).
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val caption = text(16f, INK, bold = false).apply {
    maxLines = 3
    maxWidth = dp(200)
    ellipsize = TextUtils.TruncateAt.END
  }
  private val actions = LinearLayout(ui).apply {
    addView(button("Detener", "Detener a tu personaje", ERROR, ERROR_SOFT) { act("stop") })
    addView(button("MundoAzul", "Volver a MundoAzul", AZUL_HONDO, AZUL_SUAVE) { act("return") },
      LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(8) })
  }

  val panel = LinearLayout(ui).apply {
    orientation = LinearLayout.VERTICAL
    background = rounded(PAPER, dp(20)).apply { setStroke(dp(1), LINE) }
    elevation = dp(4).toFloat()
    setPadding(dp(12), dp(10), dp(12), dp(10))
    addView(status)
    addView(caption)
    addView(actions, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(8) })
  }

  val options = text(16f, INK, bold = true).apply {
    gravity = Gravity.CENTER
    val circle = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(PAPER)
      setStroke(dp(1), LINE)
    }
    background = InsetDrawable(RippleDrawable(ColorStateList.valueOf(PRESS), circle, null), dp(OPTIONS_INSET))
    elevation = dp(3).toFloat()
    isClickable = true
    isFocusable = true
    setOnClickListener { toggle() }
    accessibilityDelegate = ButtonRole
  }

  /**
   * Quieta y sin abrir, solo la cara y Opciones; el globo aparece cuando hay
   * algo que decir o se abren las opciones. Sin cabeza (`failed`), el aviso y
   * Detener y MundoAzul quedan siempre a la vista y Opciones sobra.
   */
  fun render(phase: String, text: String, open: Boolean, failed: Boolean) {
    if (failed) {
      // Antes de cambiar el texto, para que TalkBack lo anuncie.
      status.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
      status.accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
    }
    panel.visibility = if (open || failed || phase != "idle") View.VISIBLE else View.GONE
    status.text = if (failed) UNAVAILABLE else CompanionFace.PROBLEM
    status.visibility = if (failed || phase == "error") View.VISIBLE else View.GONE
    caption.text = text
    caption.visibility = if (text.isEmpty()) View.GONE else View.VISIBLE
    actions.visibility = if (open || failed) View.VISIBLE else View.GONE
    options.visibility = if (failed) View.GONE else View.VISIBLE
    options.text = if (open) "×" else "•••"
    options.setTextSize(TypedValue.COMPLEX_UNIT_SP, if (open) 22f else 16f)
    options.contentDescription = if (open) "Ocultar opciones" else "Opciones: Detener o volver a MundoAzul"
  }

  private fun button(label: String, spoken: String, fg: Int, bg: Int, onClick: () -> Unit) = text(16f, fg, bold = true).apply {
    text = label
    contentDescription = spoken
    gravity = Gravity.CENTER
    minHeight = dp(48)
    minWidth = dp(48)
    setPadding(dp(14), dp(6), dp(14), dp(6))
    background = RippleDrawable(ColorStateList.valueOf(PRESS), rounded(bg, dp(16)), rounded(PAPER, dp(16)))
    isClickable = true
    isFocusable = true
    setOnClickListener { onClick() }
    accessibilityDelegate = ButtonRole
  }

  private fun text(sp: Float, color: Int, bold: Boolean) = TextView(ui).apply {
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
    setTextColor(color)
    typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    setLineSpacing(0f, 1.15f)
  }

  private fun rounded(color: Int, radius: Int) = GradientDrawable().apply {
    cornerRadius = radius.toFloat()
    setColor(color)
  }

  private fun dp(value: Int) = (value * density + 0.5f).toInt()
}

/** TalkBack los anuncia como botones. */
private object ButtonRole : View.AccessibilityDelegate() {
  override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
    super.onInitializeAccessibilityNodeInfo(host, info)
    info.className = Button::class.java.name
  }
}
