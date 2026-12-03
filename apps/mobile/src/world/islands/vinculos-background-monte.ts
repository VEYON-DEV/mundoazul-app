import type { Fondo } from './vinculos-background';
import { STONE } from './vinculos-background-casas';

/*
 * Lo natural de la otra orilla: el monte detrás del barrio, en franjas que
 * suben hasta la cresta (bosque abajo, matorral y roca arriba). Las columnas
 * son angostas y su alto cambia de a poco, así la silueta baja en escalones
 * finos como una ladera y no en torres; arbolitos y lajas de roca rompen el
 * borde de cada franja. Tiene un sendero en zigzag, una ermita en el hombro y,
 * a la izquierda, un cabo lejano con su faro al otro lado de la bahía.
 */

/** Cresta del monte: [u, alto]. Cumbre mayor a la derecha, otra menor a la izquierda y un collado; a la izquierda baja al mar. */
const RIDGE: readonly (readonly [number, number])[] = [
  [-34, 0], [-26, 1.2], [-20, 3.4], [-15, 7.2], [-11, 11.0], [-8, 13.0], [-6, 12.6], [-3, 10.8], [0, 10.4],
  [3, 12.4], [5.5, 14.6], [7.5, 15.0], [9.5, 14.2], [12, 12.6], [15, 12.0], [18.5, 10.0], [24, 7.0], [34, 2.6],
];
/** Columnas angostas (la silueta baja en escalones finos) y franjas hondas hacia la cámara. */
const CU = 1.2;
const CV = 2.8;
const ROWS = 4;
const U0 = -30;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const snap = (h: number) => Math.round(h / 0.4) * 0.4;
function ridgeH(u: number): number {
  for (let i = 1; i < RIDGE.length; i++) {
    const [u0, h0] = RIDGE[i - 1]!;
    const [u1, h1] = RIDGE[i]!;
    if (u <= u1) return lerp(h0, h1, Math.max(0, (u - u0) / (u1 - u0)));
  }
  return 0;
}
/** La cresta no va recta: se adelanta y se atrasa. */
const ridgeV = (u: number) => -57.5 - 2.6 * Math.sin(u * 0.23) - 1.2 * Math.cos(u * 0.61);

/** Alto del monte: la cresta con ondulaciones suaves (nudos cada 4.5 m) y franjas que bajan hacia la cámara. */
class Relief {
  private readonly knots: number[];
  constructor(f: Fondo) {
    this.knots = Array.from({ length: 20 }, () => f.rnd(-1, 1));
  }
  private wobble(u: number): number {
    const x = (u + 40) / 4.5;
    const i = Math.floor(x);
    const t = x - i;
    return lerp(this.knots[i] ?? 0, this.knots[i + 1] ?? 0, t * t * (3 - 2 * t)) * 0.9;
  }
  /** Alto (escalonado) de la franja `k` (0 = cresta) en la columna `u`. */
  row(u: number, k: number): number {
    return snap(ridgeH(u) + this.wobble(u) - k * 1.8 - k * k * 0.15);
  }
  /** Columna y franja que caen en (u, v), y su alto: para apoyar el sendero y la ermita. */
  at(u: number, v: number): { u: number; v: number; y: number } {
    const cu = U0 + Math.round((u - U0) / CU) * CU;
    const k = Math.min(ROWS - 1, Math.max(0, Math.round((v - ridgeV(cu)) / CV)));
    return { u: cu, v: ridgeV(cu) + k * CV, y: this.row(cu, k) };
  }
}

export function monte(f: Fondo) {
  const relief = new Relief(f);
  // El color va por manchas de varias columnas (no a rayas): la ladera se lee continua.
  let patch = 0;
  let left = 0;
  for (let u = U0; u <= -U0 + 0.01; u += CU) {
    if (left-- <= 0) {
      patch = f.rnd(0, 1);
      left = 2 + Math.floor(f.rnd(0, 4));
    }
    for (let k = 0; k < ROWS; k++) {
      const h = relief.row(u, k);
      const v = ridgeV(u) + k * CV;
      // Lo que queda dentro o detrás de las terrazas altas del barrio no se ve.
      if (h < 0.4 || (v > -48 && h < (u > -10 ? 9.2 : 6.4))) continue;
      f.box(CU + 0.02, h + 3.2, CV + 0.02, slopeColor(h, k, patch), u, -3.2, v);
      cover(f, u, v + CV / 2 - 0.4, h, k);
    }
  }
  path(f, relief);
  hermitage(f, relief);
  cape(f);
}

/** Roca tibia en las cumbres, matorral a media altura y bosque abajo. */
function slopeColor(h: number, k: number, patch: number): string {
  if (k === 0 && h > 12.4) return patch < 0.5 ? '#A9A19B' : '#B4ACA5';
  if (h > 11) return patch < 0.4 ? '#A39C8E' : '#879A62';
  if (h > 7.5) return patch < 0.5 ? '#7B9258' : '#86985F';
  return patch < 0.5 ? '#557F47' : '#4D7744';
}

/** Borde de cada franja: lajas de roca planas en las cumbres, copas de árboles más abajo. */
function cover(f: Fondo, u: number, v: number, h: number, k: number) {
  if (k === 0 && h > 12.4) {
    if (f.chance(0.22)) f.box(f.rnd(1.4, 2.4), f.rnd(0.35, 0.65), f.rnd(1.0, 1.6), '#BBB3AC', u + f.rnd(-0.3, 0.3), h - 0.1, v - f.rnd(0.4, 1.2), f.rnd(-0.6, 0.6));
    return;
  }
  if (!f.chance(h > 11 ? 0.3 : 0.5)) return;
  const s = f.rnd(0.9, 1.5) * (h > 11 ? 0.75 : 1);
  const tu = u + f.rnd(-0.4, 0.4);
  const tv = v - f.rnd(0, 0.8);
  f.box(s, s * 0.75, s * 0.9, f.pick(['#3F6F3E', '#4A7D43', '#355F38']), tu, h - 0.05, tv, f.rnd(-0.5, 0.5));
  if (f.chance(0.35)) f.box(s * 0.55, s * 0.4, s * 0.5, '#5A8C4C', tu + 0.1, h + s * 0.7, tv);
}

/** Sendero de piedra en zigzag que sube desde lo alto del barrio hasta la ermita. */
function path(f: Fondo, relief: Relief) {
  const pts: readonly (readonly [number, number])[] = [[9.5, -48.5], [5.5, -50.5], [10.5, -52.5], [7.5, -54], [12.4, -55]];
  for (let s = 1; s < pts.length; s++) {
    const [u0, v0] = pts[s - 1]!;
    const [u1, v1] = pts[s]!;
    const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 0.9);
    const turn = Math.atan2(u1 - u0, v1 - v0);
    for (let t = 0; t < n; t++) {
      const u = lerp(u0, u1, t / n);
      const v = lerp(v0, v1, t / n);
      f.box(0.55, 0.12, 0.9, '#E2CDA6', u, relief.at(u, v).y, v, turn);
    }
  }
}

/** Ermita blanca en el hombro del monte, con su espadaña y un ciprés. */
function hermitage(f: Fondo, relief: Relief) {
  const { u, v, y } = relief.at(12.6, -55);
  f.box(2.4, 0.3, 2.4, STONE, u, y, v);
  f.box(1.6, 1.5, 2.2, '#F7F1E8', u, y + 0.3, v);
  f.box(0.5, 0.8, 0.06, '#6B4228', u, y + 0.3, v + 1.12);
  [1.9, 1.3, 0.7].forEach((w, i) => f.box(w, 0.2, 2.5, i % 2 ? '#DD8150' : '#C8643B', u, y + 1.8 + i * 0.2, v));
  f.box(0.9, 0.9, 0.2, '#F7F1E8', u, y + 1.8, v + 1.0).box(0.34, 0.4, 0.22, '#5A4636', u, y + 2.1, v + 1.0);
  cypress(f, u - 1.6, v + 0.4, y, 2.6);
}

/** Cabo lejano a la izquierda, al otro lado de la bahía, con su faro. */
function cape(f: Fondo) {
  for (let u = -36; u <= -6; u += 3.4) {
    const t = (u + 36) / 30;
    const h = 2.4 + Math.sin(t * Math.PI) * 6.4 + f.rnd(-0.8, 0.8);
    const v = -86 - Math.cos(t * 2.4) * 5;
    f.box(3.6, h + 3.2, 7, h > 5.5 ? '#8E9A7E' : '#7D9268', u, -3.2, v);
    f.box(2.2, 1.2, 4, '#6E8A5C', u + 0.4, h - 0.2, v + 0.6);
  }
  f.box(0.9, 3.2, 0.9, '#F7F1E8', -16, 5.0, -86).box(0.6, 0.5, 0.6, '#E8643C', -16, 8.2, -86).box(1.0, 0.2, 1.0, '#E8643C', -16, 8.7, -86);
}

/* ---------- Árboles de la ladera (los usa también el barrio) ---------- */

/** Ciprés: tres tramos que se angostan. */
export function cypress(f: Fondo, u: number, v: number, y: number, h: number) {
  f.box(0.18, 0.4, 0.18, '#5A3A22', u, y, v);
  f.box(0.72, h * 0.45, 0.72, '#2D6B3D', u, y + 0.3, v);
  f.box(0.56, h * 0.33, 0.56, '#3A7F48', u, y + 0.3 + h * 0.45, v);
  f.box(0.3, h * 0.24, 0.3, '#2D6B3D', u, y + 0.3 + h * 0.78, v);
}

/** Pino piñonero: tronco alto y copa ancha y plana, como un paraguas. */
export function pine(f: Fondo, u: number, v: number, y: number, s = 1) {
  f.box(0.24 * s, 2.3 * s, 0.24 * s, '#6A4A30', u, y, v);
  f.box(0.9 * s, 0.18 * s, 0.18 * s, '#6A4A30', u + 0.3 * s, y + 2.0 * s, v, 0.4);
  f.box(2.6 * s, 0.55 * s, 2.0 * s, '#3F7A3E', u + 0.2 * s, y + 2.2 * s, v, 0.3);
  f.box(1.7 * s, 0.42 * s, 1.4 * s, '#4E8E46', u + 0.4 * s, y + 2.7 * s, v - 0.1 * s, -0.2);
}

/** Olivo: tronco corto y copa gris verdosa en dos bloques. */
export function olive(f: Fondo, u: number, v: number, y: number) {
  f.box(0.2, 0.55, 0.2, '#6A5038', u, y, v);
  f.box(1.05, 0.6, 0.9, '#8BA36A', u, y + 0.5, v, f.rnd(-0.4, 0.4));
  f.box(0.62, 0.34, 0.6, '#A1B67F', u + 0.12, y + 1.0, v - 0.05);
}

/** Mata o arbusto, a veces con flores. */
export function shrub(f: Fondo, u: number, v: number, y: number, s = 1) {
  f.box(0.9 * s, 0.5 * s, 0.8 * s, f.pick(['#4F9A47', '#5E9A4E', '#3E8A46']), u, y, v, f.rnd(-0.4, 0.4));
  if (f.chance(0.4)) f.box(0.36 * s, 0.22 * s, 0.36 * s, f.pick(['#D6287A', '#F58CC0', '#FFFFFF']), u + 0.15, y + 0.45 * s, v + 0.15);
}
