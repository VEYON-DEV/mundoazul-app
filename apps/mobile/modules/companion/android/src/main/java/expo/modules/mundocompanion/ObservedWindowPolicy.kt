package expo.modules.mundocompanion

/**
 * Qué app mira tu personaje cuando le hablas fuera de MundoAzul.
 *
 * Primero la app activa o enfocada. Al tocar o hablarle a la cara flotante, el sistema puede dar por activa
 * nuestra ventana (que no es una app) y ninguna app queda activa ni enfocada; entonces vale la app visible de
 * más arriba que no sea MundoAzul. Sin este respaldo el turno salía sin pantalla («no_window»).
 */
internal object ObservedWindowPolicy {
  fun <W> pick(apps: List<W>, current: (W) -> Boolean, layer: (W) -> Int, ours: (W) -> Boolean): W? =
    apps.firstOrNull(current) ?: apps.filterNot(ours).maxByOrNull(layer)
}
