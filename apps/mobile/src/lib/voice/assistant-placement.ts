import { space } from '../../theme';
import type { MicBox } from './mic-anchor';

/*
 * Dónde va la tarjeta del asistente (sin dibujar nada, para probarlo aparte):
 * sale del micrófono de la pantalla como un globo, encima si el micrófono está
 * abajo y debajo si está arriba, sin taparlo nunca, así se puede volver a
 * mantenerlo presionado en cualquier momento. Normalmente ocupa a lo sumo un
 * 30 % del alto y el resto del juego se sigue viendo; «Ver todo» la deja crecer
 * hasta el borde libre. Sin micrófono a la vista va arriba y lleva el suyo.
 */

/** Parte del alto que ocupa la tarjeta sin «Ver todo». */
export const NORMAL_SHARE = 0.3;
/** Del borde del micrófono a la tarjeta: su halo crece 6 px y el piquito asoma. */
export const MIC_GAP = 14;
/** Lo mínimo para el encabezado, una línea y un botón, aunque el teclado apriete. */
const MIN_CARD = 140;
/** El piquito no sale de las esquinas redondeadas de la tarjeta. */
const TAIL_INSET = 30;

export interface PlacementInput {
  /** El área del asistente (toda la ventana). */
  area: { width: number; height: number };
  insets: { top: number; bottom: number };
  /** El micrófono de la pantalla, en coordenadas del área; null si no hay. */
  mic: MicBox | null;
  /** Dónde terminan los controles de una pantalla que ya muestra a tu personaje en 3D. */
  stageTop: number | null;
  keyboard: number;
  expanded: boolean;
}

export interface Placement {
  /** Borde de la pantalla al que se pega la tarjeta y a qué distancia. */
  edge: 'top' | 'bottom';
  offset: number;
  maxHeight: number;
  /** Centro del piquito hacia el micrófono, desde el borde izquierdo de la tarjeta. */
  tail: number | null;
  /** La pantalla no tiene micrófono a la vista: la tarjeta lleva el suyo. */
  ownMic: boolean;
}

export function placeCard({ area, insets, mic, stageTop, keyboard, expanded }: PlacementInput): Placement {
  const top = Math.max(insets.top + space.sm, stageTop ?? 0);
  const bottom = Math.max(insets.bottom, keyboard) + space.sm;
  const fit = (edge: Placement['edge'], offset: number, tail: number | null, ownMic: boolean): Placement => {
    const room = area.height - offset - (edge === 'top' ? bottom : top);
    const cap = expanded ? room : Math.min(room, area.height * NORMAL_SHARE);
    return { edge, offset, maxHeight: Math.max(MIN_CARD, Math.floor(cap)), tail, ownMic };
  };

  if (!mic || mic.y + mic.height <= 0 || mic.y >= area.height) return fit('top', top, null, true);

  const width = area.width - space.sm * 2;
  const tail = Math.min(Math.max(mic.x + mic.width / 2 - space.sm, TAIL_INSET), width - TAIL_INSET);
  if (mic.y + mic.height / 2 > area.height / 2) {
    const above = area.height - mic.y + MIC_GAP;
    // Con el teclado abierto encima del micrófono, el piquito no apunta a nada.
    return above >= bottom ? fit('bottom', above, tail, false) : fit('bottom', bottom, null, false);
  }
  const below = mic.y + mic.height + MIC_GAP;
  return below >= top ? fit('top', below, tail, false) : fit('top', top, null, false);
}
