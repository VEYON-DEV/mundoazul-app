import { shade } from '../blocks';
import { C } from '../kit';
import {
  broadleaf,
  CLIFF,
  CLIFF_H,
  crags,
  FAR,
  type Fondo,
  HILLS,
  hillTop,
  LEDGE,
  MID,
  NEAR,
  pine,
  shrub,
  type Tone,
  toneAt,
} from './movimiento-background-parts';
import { FALL, FOAM, WATER, within } from './movimiento-terrain';

/*
 * Sierra del fondo: la cumbre nevada de la esquina, una cresta que baja hasta
 * la cascada con muescas y hombros, cornisas de roca en cada escalón de los
 * cerros y bosques de pinos que se apoyan en su terraza. La cascada nace más
 * arriba, entre dos peñas, y cae en dos saltos.
 */

const SNOW = '#F3F6FB';
const SNOW_SHADE = '#DCE3F0';

/** Escaleras y bancales del caserío: ahí las caras del cerro quedan libres. */
const STAIRS_Z: readonly [number, number] = [-10.4, -9.4];
const FIELDS_X: readonly [number, number] = [-10.5, -7.6];

/** Cresta del fondo, de la cumbre a la cascada: [x0, x1, frente, alto, ancho y alto de su peña]. */
const RIDGE: readonly (readonly [number, number, number, number, number, number])[] = [
  [-12.9, -11.3, -13.6, 6.4, 0.9, 1.1],
  [-11.3, -10.1, -13.9, 5.3, 0.5, 0.4],
  [-10.1, -8.8, -13.5, 6.0, 0.7, 0.7],
  [-8.8, -7.4, -13.8, 4.9, 0.6, 0.5],
  [-7.4, -5.9, -13.4, 4.1, 0.5, 0.6],
];

/** Bosquecitos: [x, z, pinos, radio]. Cada pino solo va si su terraza lo sostiene entero. */
const WOODS: readonly (readonly [number, number, number, number])[] = [
  [-10.5, -11.9, 5, 0.9],
  [-13.0, -11.6, 4, 1.0],
  [-12.4, -13.1, 3, 0.6],
  [-8.5, -12.6, 5, 0.9],
  [-14.3, -8.0, 3, 0.6],
  [-14.0, -3.6, 3, 0.9],
];

export function sierra(f: Fondo) {
  summit(f);
  ridge(f);
  ledges(f);
  woods(f);
}

/** Cumbre de la esquina: roca fría en pisos corridos hacia atrás, con nieve en los bordes y bajando por las grietas. */
function summit(f: Fondo) {
  const { b } = f;
  const rock = FAR.rock;
  // [ancho, alto, fondo, x, base, z]: cada piso más chico y corrido hacia la esquina.
  const tiers = [
    [2.1, 1.3, 1.4, -14.0, 6.2, -14.3],
    [1.5, 1.0, 1.1, -14.2, 7.5, -14.45],
    [1.0, 0.8, 0.8, -14.35, 8.5, -14.6],
    [0.55, 0.6, 0.45, -14.55, 9.3, -14.7],
  ] as const;
  tiers.forEach(([w, h, d, x, y, z], i) => {
    b.box(w, h, d, rock[i % 3]!, x, y, z);
    // Nieve sobre el borde de cada piso (la del último, la cumbre entera).
    b.box(w + 0.06, 0.12, d + 0.06, i < 2 ? SNOW_SHADE : SNOW, x, y + h - 0.02, z);
  });
  // Peña lateral y una veta oscura que cruza la cara que mira al valle.
  b.box(0.8, 0.9, 0.7, rock[1]!, -13.25, 6.2, -14.6).box(0.84, 0.1, 0.74, SNOW, -13.25, 7.08, -14.6);
  b.box(2.14, 0.08, 0.06, shade(rock[0]!, 0.8), -14.0, 6.75, -13.58);
  // Lenguas de nieve en las grietas de las dos caras.
  for (const [x, y, z, h] of [[-14.5, 6.7, -13.57, 0.8], [-13.6, 7.0, -13.57, 0.5], [-14.1, 7.9, -13.88, 0.6]] as const) b.box(0.22, h, 0.05, SNOW, x, y, z);
  for (const [y, z, h] of [[6.5, -14.0, 0.9], [7.7, -14.2, 0.55]] as const) b.box(0.05, h, 0.24, SNOW, -12.93, y, z);
  // Un manchón de nieve que quedó en el escalón de abajo.
  b.box(0.7, 0.08, 0.4, SNOW, -12.1, 4.7, -13.2);
}

/** Cresta de atrás: cada tramo con su peña encima y una muesca entre tramos, para que el borde no quede recto. */
function ridge(f: Fondo) {
  const { b } = f;
  for (const [x0, x1, front, h, pw, ph] of RIDGE) {
    const x = (x0 + x1) / 2;
    const w = x1 - x0;
    const d = front + 15;
    const base = hillTop(x, -14.9);
    const tone = h > 5 ? FAR : MID;
    const c = f.pick(tone.rock);
    b.box(w, h - base, d, c, x, base, -15 + d / 2);
    b.box(w + 0.04, 0.14, d + 0.04, tone.grass, x, h - 0.1, -15 + d / 2);
    // Peña de la cresta, corrida a un lado; a veces con un escalón más.
    const px = x + f.rnd(-w / 4, w / 4);
    b.box(pw, ph, d * 0.7, shade(c, 1.05), px, h, -15 + d * 0.4).box(pw + 0.04, 0.08, d * 0.7 + 0.04, tone.grass, px, h + ph - 0.04, -15 + d * 0.4);
    if (ph > 0.6) b.box(pw * 0.5, ph * 0.5, d * 0.4, c, px + pw * 0.2, h + ph, -15 + d * 0.3);
    if (h > 6.2) b.box(pw * 0.56, 0.1, d * 0.42, SNOW, px + pw * 0.2, h + ph * 1.5, -15 + d * 0.3);
    crags(f, { top: h, at: front, a: x0, b: x1, facesX: false, below: (u) => hillTop(u, front + 0.3), reach: 0.36 }, tone);
    // Pinos chicos sobre la cresta, lejos de la peña.
    for (let i = 0; i < 2; i++) {
      const tx = x0 + 0.3 + f.rand() * (w - 0.6);
      if (Math.abs(tx - px) > pw / 2 + 0.3) pine(f, tx, h + 0.04, front - f.rnd(0.35, d - 0.3), f.rnd(0.9, 1.5), tone, f.rand() < 0.5);
    }
  }
  // Sobre la cresta que da a la cascada, el hombro se ablanda con matas.
  shrub(f, -6.3, 4.14, -13.9, 0.6, MID.pine[1]);
}

/** Cornisas en las caras de cada escalón de los cerros que miran al valle (al frente, +z, y al costado, +x). */
function ledges(f: Fondo) {
  for (const [r, h] of HILLS) {
    const [x0, z0, x1, z1] = r;
    // Al pie del costado de los cerros bajos está el peñasco: esa cara no se ve.
    const front = (u: number) => hillTop(u, z1 + 0.3);
    const side = (u: number) => (within(CLIFF, x1 + 0.3, u) ? CLIFF_H : hillTop(x1 + 0.3, u));
    const reachOf = (low: number) => (low === 0 ? 0.24 : 0.42);
    crags(f, { top: h, at: z1, a: x0, b: x1, facesX: false, below: front, reach: reachOf(front((x0 + x1) / 2)), skip: (u) => z1 === -9.0 && u > FIELDS_X[0] && u < FIELDS_X[1] });
    crags(f, { top: h, at: x1, a: z0, b: z1, facesX: true, below: side, reach: reachOf(side((z0 + z1) / 2)), skip: (u) => x1 === -7.6 && u > STAIRS_Z[0] && u < STAIRS_Z[1] });
  }
}

/** Bosques en las terrazas del cerro: pinos de alturas distintas, abetos angostos entre los anchos. */
function woods(f: Fondo) {
  for (const [cx, cz, n, rad] of WOODS) {
    for (let i = 0; i < n; i++) {
      const x = cx + f.rnd(-rad, rad);
      const z = cz + f.rnd(-rad, rad);
      const y = hillTop(x, z);
      // La copa entera sobre la misma terraza: nada flota ni se mete en el escalón de atrás.
      const flat = [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].every(([dx, dz]) => hillTop(x + dx!, z + dz!) === y);
      if (!flat || y === 0 || (y === 2.0 && z > -11 && x > -11.4)) continue;
      const tone: Tone = y >= 4.7 ? FAR : y >= 3.3 ? MID : NEAR;
      if (f.rand() < 0.22) broadleaf(f, x, y, z, f.rnd(1.0, 1.4), shade(tone.pine[1], 1.25));
      else pine(f, x, y, z, f.rnd(1.3, 2.7), tone, f.rand() < 0.4);
    }
  }
}

/**
 * Cascada en dos saltos: el arroyo baja entre dos peñas del fondo, cae a una
 * repisa del peñasco y de ahí a la poza. Las caras del peñasco llevan vetas,
 * musgo y helechos a los lados del agua.
 */
export function cascade(f: Fondo) {
  const { b } = f;
  const back = LEDGE;
  const d = back + 15;
  const zc = -15 + d / 2;
  const LIP = 4.0;
  // Peñas a los lados del arroyo de arriba (la de la izquierda, más alta) y el lecho entre ellas.
  for (const [x, w, top, c] of [[-5.03, 1.34, 4.9, MID.rock[0]!], [-2.17, 1.34, 4.35, MID.rock[2]!], [-3.6, 1.52, LIP, MID.rock[1]!]] as const) {
    b.box(w, top - CLIFF_H, d, c, x, CLIFF_H, zc);
    if (top > LIP) b.box(w + 0.04, 0.12, d + 0.04, MID.grass, x, top - 0.08, zc);
  }
  b.box(0.9, 0.5, 1.5, MID.rock[1]!, -5.15, 4.9, -14.1).box(0.94, 0.1, 1.54, MID.grass, -5.15, 5.36, -14.1);
  b.box(0.7, 0.36, 1.2, MID.rock[0]!, -1.95, 4.35, -14.2);
  // Arroyo de arriba, su borde de piedras y el salto hasta la repisa.
  b.box(1.0, 0.06, d, WATER, -3.6, LIP, zc);
  for (const sx of [-4.18, -3.02]) b.box(0.2, 0.16, d, C.stone, sx, LIP, zc);
  b.box(0.9, LIP - CLIFF_H + 0.06, 0.18, FALL, -3.6, CLIFF_H, back + 0.06);
  for (const [y, w] of [[3.1, 0.8], [3.5, 0.6], [3.8, 0.7]] as const) b.box(w, 0.09, 0.05, FOAM, -3.6 + f.rnd(-0.1, 0.1), y, back + 0.17);
  b.box(1.3, 0.07, 0.5, FOAM, -3.6, CLIFF_H + 0.04, back + 0.35);
  // Vetas en las caras de las peñas que dan al valle.
  for (const [x0, x1, top] of [[-5.7, -4.36, 4.9], [-2.84, -1.5, 4.35]] as const) {
    crags(f, { top, at: back, a: x0, b: x1, facesX: false, below: () => CLIFF_H, reach: 0.28 }, MID);
  }
  crags(f, { top: 4.35, at: -1.5, a: -15, b: back, facesX: true, below: () => 0.78, reach: 0.3 }, MID);
  // El peñasco de abajo: vetas a los dos lados de la caída y en su costado sobre la terraza.
  for (const [x0, x1] of [[-5.7, -4.42], [-2.78, -1.5]] as const) {
    crags(f, { top: CLIFF_H, at: -10.6, a: x0, b: x1, facesX: false, below: () => 0.25, reach: 0.18 }, NEAR);
  }
  crags(f, { top: CLIFF_H, at: -1.5, a: back, b: -10.6, facesX: true, below: () => 0.78, reach: 0.26 }, NEAR);
  // Musgo y helechos que cuelgan junto al agua.
  for (const [x, y] of [[-4.5, 2.3], [-4.55, 1.2], [-2.7, 1.9], [-2.65, 0.7]] as const) {
    f.fol.box(0.18, 0.5, 0.12, '#4E9A3E', x, y - 0.3, -10.5).box(0.3, 0.14, 0.2, '#6DB24C', x, y + 0.15, -10.52);
  }
  for (const [x, y, z] of [[-4.5, LIP, -12.6], [-2.72, LIP, -12.55], [-4.6, CLIFF_H, -10.75], [-2.6, CLIFF_H, -10.8]] as const) {
    shrub(f, x, y, z, 0.42, '#5AAE4E');
  }
  // Arbolitos sobre la repisa y en lo alto de las peñas.
  pine(f, -5.2, CLIFF_H, -11.6, 1.5, NEAR, true);
  pine(f, -1.95, CLIFF_H, -12.0, 1.2, NEAR);
  pine(f, -5.25, 5.36, -14.3, 1.6, MID, true);
  pine(f, -4.7, 4.9, -13.2, 1.1, MID);
  broadleaf(f, -2.1, 4.35, -13.4, 1.0, '#6E9E4A');
  shrub(f, -1.8, 4.71, -14.4, 0.5, MID.pine[1]);
  // Piedras sueltas sobre la repisa, a los lados del arroyo.
  for (const [x, z, s] of [[-4.95, -11.0, 0.42], [-2.3, -11.2, 0.36], [-5.4, -12.3, 0.3]] as const) {
    b.box(s, s * 0.6, s, toneAt(CLIFF_H).rock[1]!, x, CLIFF_H, z).box(s * 0.7, 0.06, s * 0.7, '#7DB55A', x, CLIFF_H + s * 0.6, z);
  }
}
