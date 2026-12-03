/*
 * Cuánto se queda a la vista el globo de tu personaje en las islas. Sale con
 * cada línea nueva y se va solo: unos segundos después de que tu personaje
 * termina de decirla o, con la voz apagada, cuando ya hubo tiempo de leerla.
 * Mientras habla no se va. Con lector de pantalla no se va solo: el lector
 * llega a él cuando la persona quiera (y tocarlo lo cierra).
 */

/** Tiempo de lectura por letra y el mínimo, para quien lee sin voz. */
export const BUBBLE_MS_PER_CHAR = 45;
export const BUBBLE_MIN_MS = 4000;
/** Lo que se queda después de que tu personaje termina de decirlo. */
export const BUBBLE_AFTER_VOICE_MS = 2500;

/** Lo que tarda en leerse la línea: 45 ms por letra y al menos 4 s. */
export function bubbleReadMs(text: string): number {
  return Math.max(BUBBLE_MIN_MS, text.trim().length * BUBBLE_MS_PER_CHAR);
}

export interface BubbleClock {
  text: string;
  /** Cuándo salió esta línea. */
  shownAt: number;
  now: number;
  /** Tu personaje está hablando ahora. */
  speaking: boolean;
  /** Cuándo terminó de hablar después de que salió la línea, o null si todavía no habló. */
  spokeAt: number | null;
  screenReader: boolean;
}

/** Cuánto le queda al globo (ms, 0 = ya se va), o null si por ahora no se va solo. */
export function bubbleTimeLeft({ text, shownAt, now, speaking, spokeAt, screenReader }: BubbleClock): number | null {
  if (screenReader || speaking) return null;
  const read = shownAt + bubbleReadMs(text);
  const heard = spokeAt === null ? read : spokeAt + BUBBLE_AFTER_VOICE_MS;
  return Math.max(0, Math.max(read, heard) - now);
}

/*
 * Dónde va el globo. Su lugar es junto a la cabeza de «Habla conmigo», sobre el
 * botón de vestir. Si ahí taparía a tu personaje en la escena (en un celular
 * chico o con letra grande), sube y queda encima de él, con la colita hacia él;
 * si arriba no cabe bajo la cabecera, se queda en su lugar. Ya subido, solo baja
 * cuando su lugar queda libre con más margen: no salta mientras tu personaje
 * camina. Corre en el hilo de la interfaz, cuadro a cuadro.
 */

/** Aire entre el globo y tu personaje. */
export const BUBBLE_GAP = 8;
/** Margen para volver a su lugar una vez subido. */
export const BUBBLE_STAY = 20;

/**
 * Cuánto sube el globo (px, 0 o negativo). `spot`: su lugar junto a la cabeza
 * (x0, y0, x1, y1 en pantalla). `avatar`: tu personaje con la marca que flota
 * sobre él (x0, y0, x1, y1 y 1 si se ve). `ceiling`: el borde de la cabecera.
 * `lifted`: si ya estaba subido.
 */
export function bubbleLift(spot: readonly number[], avatar: readonly number[], ceiling: number, lifted: boolean): number {
  'worklet';
  if (spot.length < 4 || avatar.length < 5 || avatar[4] !== 1 || !(spot[3]! > spot[1]!)) return 0;
  const pad = lifted ? BUBBLE_STAY : BUBBLE_GAP;
  const covers = spot[0]! < avatar[2]! + pad && spot[2]! > avatar[0]! - pad && spot[1]! < avatar[3]! + pad && spot[3]! > avatar[1]! - pad;
  if (!covers) return 0;
  const dy = avatar[1]! - BUBBLE_GAP - spot[3]!;
  return dy < 0 && spot[1]! + dy >= ceiling + BUBBLE_GAP ? dy : 0;
}

/** Dónde va la colita de abajo del globo subido (desde su borde izquierdo): bajo el centro de tu personaje. */
export function bubbleTailX(spot: readonly number[], avatar: readonly number[], tail: number, corner: number): number {
  'worklet';
  const width = spot[2]! - spot[0]!;
  const at = (avatar[0]! + avatar[2]!) / 2 - spot[0]! - tail / 2;
  return Math.min(Math.max(at, corner), Math.max(corner, width - corner - tail));
}
