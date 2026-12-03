/*
 * Cuándo brilla la Energía Azul: solo si creció desde la última vez que la
 * viste en pantalla. La energía puede subir sin que la veas (una actividad
 * tapa Mi Mundo, y dentro de una isla la insignia no está); ese brillo espera
 * a que la insignia vuelva a verse y se ve una sola vez, aunque haya subido
 * varias veces.
 */

export interface GlintInput {
  /** Energía actual; `undefined` mientras no hay datos (cargando o sesión cerrada). */
  value: number | undefined;
  /** Mi Mundo es la pantalla enfocada (no hay una actividad encima). */
  focused: boolean;
  /** La insignia está puesta y sin tapar: fuera de las islas y con el mundo ya armado. */
  onScreen: boolean;
  /** Movimiento reducido: nunca brilla. */
  still: boolean;
}

/**
 * Da la energía vista tras este render y si el brillo se ve ahora. `seen` es
 * la última energía que la persona tuvo a la vista (`undefined` si aún no vio
 * ninguna).
 */
export function glintStep(seen: number | undefined, { value, focused, onScreen, still }: GlintInput): { seen: number | undefined; play: boolean } {
  // Sin datos se olvida lo visto: la próxima cuenta empieza sin brillo.
  if (value === undefined) return { seen: undefined, play: false };
  // Oculta, lo visto no cambia: la subida queda pendiente para cuando vuelva a verse.
  if (!focused || !onScreen) return { seen, play: false };
  // La primera energía que ves no brilla.
  return { seen: value, play: seen !== undefined && value > seen && !still };
}
