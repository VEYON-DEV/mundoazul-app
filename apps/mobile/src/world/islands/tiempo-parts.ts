import { C, type Kit } from '../kit';

/*
 * Colores y piezas chicas de la Torre del Tiempo: arenisca cálida al sol, añil
 * y lavanda, con acentos dorados. Lo lejano (el cerro del fondo) va un poco
 * más claro y frío, para que se lea a distancia.
 */

export const T = {
  grass: '#A6D07A',
  grassPatch: '#97C56E',
  sand: '#E9D2A4',
  sandShade: '#D6B983',
  sandDeep: '#C29E66',
  cream: '#F7EBD0',
  paver: '#EEDDB8',
  paver2: '#E2CC9E',
  indigo: '#2E37A0',
  blue: '#3F4BC4',
  tile: '#3A4CC0',
  tile2: '#5164D6',
  lavender: '#A88BE6',
  lilac: '#C7B2F2',
  violet: '#8467D0',
  gold: '#F2C14E',
  goldLight: '#FCD34D',
  terracotta: '#D8774A',
  terracotta2: '#C4633A',
  farWall: '#F1E6D4',
  farRoof: '#D08C6A',
  shutter: '#3D5AC8',
  water: '#5EC2EA',
  waterLight: '#BDEBFF',
  leaf: '#5FA845',
  leaf2: '#7BBF57',
  cypress: '#2F6B3A',
  cypress2: '#3D8048',
  window: '#FFD68A',
  lantern: '#FFB45A',
} as const;

/** Flores de los maceteros: lavanda, lila, amarillo, blanco y rosa. */
export const BLOOMS = [T.lavender, T.lilac, T.goldLight, C.white, '#F28AB0', T.violet] as const;

/** Macetero de arenisca con una mata en flor (apoyado en `y`). */
export function planter(k: Kit, x: number, z: number, w = 0.7, d = 0.7, y = 0) {
  const { b } = k;
  b.box(w, 0.42, d, T.sandDeep, x, y, z).box(w + 0.06, 0.06, d + 0.06, T.sandShade, x, y + 0.42, z);
  b.box(w - 0.16, 0.2, d - 0.16, T.leaf, x, y + 0.48, z);
  for (let i = 0; i < 3; i++) b.box(0.16, 0.12, 0.16, k.pick(BLOOMS), x + (i - 1) * (w / 3.4), y + 0.66, z + (i % 2 ? 0.12 : -0.1));
}

/** Maceta de barro con lavanda. */
export function pot(k: Kit, x: number, z: number, y = 0) {
  k.b.box(0.42, 0.36, 0.42, T.terracotta2, x, y, z).box(0.48, 0.06, 0.48, T.terracotta, x, y + 0.36, z);
  k.fol.box(0.34, 0.34, 0.34, T.leaf, x, y + 0.42, z).box(0.22, 0.2, 0.22, T.lavender, x + 0.04, y + 0.72, z - 0.03);
}

/** Ciprés: columna verde oscura, angosta y alta (se mece apenas con el viento). */
export function cypress(k: Kit, x: number, z: number, h = 3.0, y = 0) {
  k.b.box(0.22, 0.4, 0.22, C.trunk, x, y, z);
  k.fol.box(0.8, h * 0.55, 0.8, T.cypress, x, y + 0.3, z).box(0.62, h * 0.3, 0.62, T.cypress2, x, y + 0.3 + h * 0.55, z);
  k.fol.box(0.3, h * 0.18, 0.3, T.cypress, x, y + 0.3 + h * 0.85, z);
}
