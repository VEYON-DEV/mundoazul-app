import { shade } from '../blocks';
import { C, type Kit } from '../kit';
import { CLIFF, CLIFF_H, closeFondo, HILLS, LEDGE, openFondo, TERRACES } from './movimiento-background-parts';
import { belfry, type Lamp, pueblo, shell, T1, T2, T3, VILLAGE } from './movimiento-background-pueblo';
import { cascade, sierra } from './movimiento-background-sierra';
import { FALL, FOAM, type Rect, WATER, WATER_Y, within } from './movimiento-terrain';

/*
 * Fondo del Valle del Movimiento: cerros escalonados que suben hasta una
 * montaña nevada, el peñasco de la cascada que alimenta el río y un pueblito
 * en terrazas con su campanario. Rodea el valle por los dos lados del fondo
 * (los que quedan lejos de la cámara) y todo va en las mallas fijas de la isla.
 *
 * Primero va el cuerpo de siempre (cerros, peñasco, terrazas y casas), en el
 * mismo orden y con el mismo azar de la isla; después, en mallas propias, el
 * detalle: cumbre, cresta, cornisas, bosques, cascada alta, caserío y marcos.
 */

const WALL = '#E7DAC0';
const LAWN = '#9FCF66';
const LIT = '#FFD98A';
const PANE = '#9CC9DE';

/** Lo que tapan cerros, peñasco y terrazas (ahí no hace falta pasto suelto ni flores). */
export const behindValley = (x: number, z: number) =>
  HILLS.some(([r]) => within(r, x, z, 0.3)) || TERRACES.some(([r]) => within(r, x, z, 0.3)) || within(CLIFF, x, z, 0.3);

export function valleBackdrop(k: Kit) {
  hills(k);
  waterfall(k);
  const levels = village(k);
  // Si la isla duerme, sus ventanas quedan apagadas (-1) y el detalle también va en gris.
  const f = openFondo(k, levels[0]! < 0);
  sierra(f);
  cascade(f);
  pueblo(f, levels);
  closeFondo(f);
}

/** Centro y medidas de un rectángulo de piso. */
const mid = (r: Rect) => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2, r[2] - r[0], r[3] - r[1]] as const;

function hills(k: Kit) {
  const { b } = k;
  for (const [r, h, side, top] of HILLS) {
    const [x, z, w, d] = mid(r);
    b.box(w, h - 0.12, d, side, x, 0, z).box(w + 0.04, 0.16, d + 0.04, top, x, h - 0.14, z);
    // Lomas sueltas sobre el borde que mira al valle: la silueta no queda en escalones rectos.
    for (let i = 0; i < 3; i++) {
      const front = k.rand() < 0.5;
      const bw = k.rnd(1.0, 2.2);
      const bx = front ? k.rnd(r[0] + 1, r[2] - 0.6) : r[2];
      const bz = front ? r[3] : k.rnd(r[1] + 1, r[3] - 0.6);
      const bh = h + k.rnd(-0.35, 0.3);
      b.box(front ? bw : 0.9, bh - 0.12, front ? 0.9 : bw, side, bx, 0, bz).box(front ? bw : 0.9, 0.14, front ? 0.9 : bw, top, bx, bh - 0.14, bz);
    }
  }
  // Pinos y árboles redondos en las franjas de cada cerro (fuera de los bancales y la escalera del caserío).
  for (const [x, z, y, h] of [
    [-13.4, -8.4, 0.9, 2.2], [-11.3, -8.3, 0.9, 2.0], [-12.5, -7.9, 0.9, 1.7], [-14.0, -5.6, 1.0, 1.8], [-14.1, -2.6, 1.0, 2.1],
    [-13.3, -9.6, 2.0, 2.0], [-12.0, -10.3, 2.0, 2.3], [-13.6, -11.6, 3.3, 1.8], [-10.4, -11.4, 3.3, 2.0], [-12.2, -12.9, 4.7, 1.6],
  ] as const) hillPine(k, x, y, z, h);
  hillTree(k, -6.35, 0.9, -8.2, 1.3, '#4FA84A');
  hillTree(k, -14.2, 2.2, -6.6, 1.2, '#5DB352');
  // Nieve en los escalones altos de la montaña.
  b.box(1.2, 0.08, 0.5, '#DCE3F0', -13.6, 6.2, -13.95).box(2.0, 0.35, 0.1, '#F3F6FB', -14.0, 5.85, -13.75);
}

/** Cascada: cae de la repisa del peñasco a la poza donde nace el río, con espuma y gotas que saltan. */
function waterfall(k: Kit) {
  const { b } = k;
  const [x, z, w, d] = mid(CLIFF);
  b.box(w, CLIFF_H - 0.12, d, '#B9A48A', x, 0, z).box(w + 0.04, 0.16, d + 0.04, '#86BD5E', x, CLIFF_H - 0.14, z);
  for (const [rx, ry, rz, s] of [[-5.2, 1.2, -10.5, 0.9], [-1.9, 0.6, -10.45, 1.0], [-4.9, 2.2, -10.55, 0.6], [-2.1, 2.0, -10.5, 0.7]] as const) {
    b.box(s, s, s * 0.8, shade('#B9A48A', 0.88), rx, ry, rz);
  }
  // Arroyo sobre la repisa (llega del salto de arriba) y la caída.
  const ledge = CLIFF[3] - LEDGE;
  const lz = (LEDGE + CLIFF[3]) / 2;
  b.box(1.4, 0.06, ledge, WATER, -3.6, CLIFF_H, lz);
  for (const sx of [-4.45, -2.75]) b.box(0.26, 0.22, ledge, C.stone, sx, CLIFF_H, lz);
  const top = CLIFF_H + 0.06;
  b.box(1.4, top - WATER_Y, 0.24, FALL, -3.6, WATER_Y, -10.48);
  for (const [y, fw] of [[0.3, 1.3], [1.0, 0.9], [1.8, 1.2], [2.45, 0.8]] as const) b.box(fw, 0.12, 0.06, FOAM, -3.6 + (k.rand() - 0.5) * 0.3, y, -10.33);
  b.box(2.0, 0.08, 0.7, FOAM, -3.6, WATER_Y, -10.0).box(1.1, 0.12, 0.4, FOAM, -3.0, WATER_Y, -9.5).box(0.8, 0.1, 0.4, FOAM, -4.3, WATER_Y, -9.6);
  k.jets(-3.6, WATER_Y + 0.25, -10.0, 6, 0.55);
  // Rocas grandes al borde de la poza.
  for (const [rx, rz, s] of [[-5.9, -8.0, 0.8], [-1.2, -8.6, 0.7], [-1.2, -7.6, 0.5]] as const) b.box(s, s * 0.7, s, '#C9BEA9', rx, 0, rz);
}

/**
 * Pueblito en terrazas: muros con piedras y enredaderas, escaleras, la loma de
 * atrás, el cuerpo de las casas y el campanario, cipreses y árboles. Devuelve
 * el nivel con que se enciende cada ventana, para que el detalle las acompañe.
 */
function village(k: Kit): number[] {
  const { b } = k;
  let below = 0;
  for (const [r, h] of TERRACES) {
    const [x, z, w, d] = mid(r);
    b.box(w, h, d, WALL, x, 0, z).box(w, 0.08, d, LAWN, x, h, z);
    // Piedras más oscuras y enredaderas en la parte del muro que asoma sobre la terraza de abajo.
    const face = h - below;
    for (let sx = r[0] + 0.8; sx < r[2] - 0.5; sx += k.rnd(1.6, 2.6)) {
      if (k.rand() < 0.5) b.box(k.rnd(0.4, 0.8), face * 0.4, 0.05, shade(WALL, 0.9), sx, below + face * k.rnd(0.1, 0.5), r[3] + 0.01);
      else b.box(0.5, face * 0.7, 0.12, '#5FA84C', sx, below + face * 0.3, r[3] + 0.04).box(0.16, 0.16, 0.06, '#F28AB0', sx + 0.12, below + face * 0.5, r[3] + 0.1);
    }
    below = h + 0.08;
  }
  // Escaleras entre terrazas.
  for (let j = 0; j < 3; j++) b.box(1.0, 0.24 * (j + 1), 0.4, C.stone, 0.5, 0, -9.0 + 1.0 - j * 0.4);
  for (let j = 0; j < 3; j++) b.box(0.9, 0.78 + 0.27 * (j + 1), 0.4, C.stone, 1.3, 0, -11.2 + 1.0 - j * 0.4);
  // Loma de atrás: tapa el mar detrás del pueblo.
  b.box(10.0, 3.3, 0.8, '#86BD5E', 10.0, 0, -14.6).box(10.0, 0.14, 0.84, '#8CC562', 10.0, 3.3, -14.6);
  for (const [lx, lw, lh] of [[6.0, 2.0, 3.8], [9.4, 2.4, 4.2], [13.2, 2.6, 3.9]] as const) b.box(lw, lh, 0.8, '#7FB55A', lx, 0, -14.6);

  const levels: number[] = [];
  const lamp: Lamp = (w, h, d, x, y, z) => {
    const level = k.autoLevel();
    levels.push(level);
    k.light(w, h, d, x, y, z, level, LIT, PANE);
  };
  for (const h of VILLAGE) shell(b, lamp, h);
  belfry(b, lamp);
  for (const [x, y, z, h] of [[-0.6, T1, -10.2, 2.6], [8.3, T1, -9.7, 2.2], [2.4, T2, -12.4, 2.4], [14.0, T2, -12.2, 2.0], [5.6, T3, -14.0, 2.4], [10.0, T3, -14.0, 2.6]] as const) {
    cypress(k, x, y, z, h);
  }
  hillTree(k, 9.4, T1, -10.4, 1.1, '#6E9E4A');
  hillTree(k, 14.4, T1, -10.0, 1.0, '#5DB352');
  return levels;
}

/** Pino escalonado sobre un cerro (y = altura de su base). */
function hillPine(k: Kit, x: number, y: number, z: number, h: number, c = '#2F7D4A') {
  k.b.box(0.26, h * 0.4, 0.26, C.trunk, x, y, z);
  for (let i = 0; i < 4; i++) {
    const w = 1.5 - i * 0.34;
    k.fol.box(w, h * 0.22, w, i % 2 ? shade(c, 1.12) : c, x, y + h * 0.3 + i * h * 0.2, z);
  }
}

/** Árbol redondo sobre un cerro o una terraza. */
function hillTree(k: Kit, x: number, y: number, z: number, h: number, c: string) {
  k.b.box(0.28, h, 0.28, C.trunk, x, y, z);
  k.fol.box(1.3, 1.0, 1.3, c, x, y + h - 0.1, z).box(0.9, 0.6, 0.9, shade(c, 1.1), x + 0.1, y + h + 0.8, z - 0.1);
}

/** Ciprés: columna verde oscura, alta y delgada, como en los pueblos del valle. */
function cypress(k: Kit, x: number, y: number, z: number, h: number) {
  k.b.box(0.2, 0.4, 0.2, C.trunk, x, y, z);
  k.fol.box(0.7, h * 0.45, 0.7, '#2F6B3E', x, y + 0.3, z).box(0.56, h * 0.35, 0.56, '#357A46', x, y + 0.3 + h * 0.45, z).box(0.32, h * 0.25, 0.32, '#3C8550', x, y + 0.3 + h * 0.8, z);
}
