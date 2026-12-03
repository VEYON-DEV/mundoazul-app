import { BlockBatch, seeded, shade } from '../blocks';
import { C, FOLIAGE_MATERIAL, type Kit } from '../kit';
import { type Rect, within } from './movimiento-terrain';

/*
 * Piezas del fondo del Valle del Movimiento: el terreno que ocupan cerros,
 * peñasco y terrazas, y lo que se arma encima (cornisas de roca, pinos,
 * ventanas). El detalle va en mallas propias con su propio azar: así el valle
 * de adelante sale idéntico, con los mismos tonos y la misma gente.
 */

/** Cerros de la esquina del fondo: [rect, alto, costado, cima]. Los más altos, más azulados por la distancia. */
export const HILLS: readonly (readonly [Rect, number, string, string])[] = [
  [[-15, -15, -6.0, -7.4], 0.9, '#93C865', '#93C865'],
  [[-15, -7.4, -12.9, -1.6], 1.0, '#93C865', '#93C865'],
  [[-15, -15, -7.6, -9.0], 2.0, '#86BD5E', '#8CC562'],
  [[-15, -9.0, -13.8, -4.6], 2.2, '#86BD5E', '#8CC562'],
  [[-15, -15, -9.4, -10.8], 3.3, '#8E9A7A', '#7DB55A'],
  [[-15, -15, -11.2, -12.4], 4.7, '#9A9CA8', '#78AE5E'],
  [[-15, -15, -12.8, -13.8], 6.2, '#A2A6C2', '#B4B9D3'],
  [[-15, -15, -13.9, -14.6], 7.4, '#AEB3CF', '#F3F6FB'],
];

/** Terrazas del pueblo: [rect, alto]. */
export const TERRACES: readonly (readonly [Rect, number])[] = [
  [[-1.6, -15, 15, -9.0], 0.7],
  [[0.4, -15, 15, -11.2], 1.5],
  [[2.8, -15, 15, -13.2], 2.3],
];

/** Peñasco de la cascada, entre la montaña y el pueblo. */
export const CLIFF: Rect = [-5.7, -15, -1.5, -10.6];
export const CLIFF_H = 2.8;
/** Borde de atrás de la repisa del peñasco: ahí cae el salto de arriba. */
export const LEDGE = -12.7;

/** Alto del cerro en un punto (0 fuera de los cerros). */
export const hillTop = (x: number, z: number) => HILLS.reduce((top, [r, h]) => (within(r, x, z) ? Math.max(top, h) : top), 0);

/** Colores de una franja del fondo: más lejos, roca más fría y verdes más grises. */
export interface Tone {
  rock: readonly string[];
  grass: string;
  pine: readonly [string, string];
}

export const NEAR: Tone = { rock: ['#C4AF92', '#B29E82', '#CFBDA0'], grass: '#8CC562', pine: ['#2F7D4A', '#3A8C55'] };
export const MID: Tone = { rock: ['#B0A697', '#A2998B', '#BAB0A1'], grass: '#86B868', pine: ['#3B7A57', '#478763'] };
export const FAR: Tone = { rock: ['#A9A7B6', '#9E9CAE', '#B4B2C1'], grass: '#9AB48C', pine: ['#56826F', '#62907C'] };
export const toneAt = (y: number) => (y <= 2.3 ? NEAR : y <= 4.8 ? MID : FAR);

const LIT = '#FFD98A';
const PANE = '#9CC9DE';

/** Lo que se dibuja del fondo: dos mallas propias y su azar. */
export interface Fondo {
  readonly k: Kit;
  /** Rocas, muros y casas. */
  readonly b: BlockBatch;
  /** Copas y pinos (se mecen con el mismo viento que el resto). */
  readonly fol: BlockBatch;
  rand(): number;
  rnd(a: number, b: number): number;
  pick<T>(list: readonly T[]): T;
}

/** `asleep`: isla dormida, el fondo también va en gris. */
export function openFondo(k: Kit, asleep: boolean): Fondo {
  const rand = seeded(4127);
  const grey = asleep ? 0.55 : 0;
  return {
    k,
    b: new BlockBatch({ jitter: 0.06, seed: 4129, skipBottom: true, grey }),
    fol: new BlockBatch({ jitter: 0.1, seed: 4133, grey }),
    rand,
    rnd: (a, b) => a + rand() * (b - a),
    pick<T>(list: readonly T[]): T {
      return list[Math.floor(rand() * list.length)]!;
    },
  };
}

/** Suma las mallas del fondo a la isla. No dan sombra: nada del fondo oscurece el valle de adelante. */
export function closeFondo(f: Fondo) {
  f.k.add(f.b.build({ castShadow: false }));
  f.k.add(f.fol.build({ castShadow: false, material: FOLIAGE_MATERIAL }));
}

/** Vidrio de una ventana que se enciende con su casa (nivel < 0: isla dormida, queda apagada). */
export function pane(f: Fondo, level: number, w: number, h: number, d: number, x: number, y: number, z: number) {
  f.b.box(w, h, d, PANE, x, y, z);
  if (level >= 0) f.k.glow(level).box(w + 0.03, h + 0.03, d + 0.03, LIT, x, y - 0.015, z);
}

/** Pino de pisos desparejos (y = altura de su base). `slim`: abeto alto y angosto. */
export function pine(f: Fondo, x: number, y: number, z: number, h: number, tone: Tone, slim = false) {
  f.b.box(0.18, h * 0.32, 0.18, C.trunk, x, y, z);
  const n = slim ? 5 : 4;
  const w0 = (slim ? 0.9 : 1.3) * Math.min(1.15, 0.5 + h * 0.28);
  const step = (h * 0.72) / n;
  for (let i = 0; i < n; i++) {
    const w = w0 * (1 - i / (n + 0.5));
    f.fol.box(w, step + 0.08, w * f.rnd(0.82, 1), tone.pine[i % 2]!, x + f.rnd(-0.05, 0.05), y + h * 0.22 + i * step, z + f.rnd(-0.05, 0.05));
  }
  f.fol.box(0.14, h * 0.12, 0.14, tone.pine[1], x, y + h * 0.22 + n * step, z);
}

/** Árbol de copa redonda en dos o tres bultos: olivo, roble o castaño. */
export function broadleaf(f: Fondo, x: number, y: number, z: number, h: number, c: string) {
  f.b.box(0.22, h * 0.6, 0.22, C.trunk, x, y, z);
  const s = 0.6 + h * 0.3;
  f.fol.box(s, s * 0.62, s * 0.9, c, x, y + h * 0.5, z);
  f.fol.box(s * 0.7, s * 0.5, s * 0.66, shade(c, 1.1), x + f.rnd(-0.18, 0.18), y + h * 0.5 + s * 0.5, z + f.rnd(-0.15, 0.15));
  if (f.rand() < 0.5) f.fol.box(s * 0.5, s * 0.4, s * 0.5, shade(c, 0.92), x + s * 0.38, y + h * 0.42, z - s * 0.12);
}

/** Mata baja apoyada en el suelo. */
export function shrub(f: Fondo, x: number, y: number, z: number, s: number, c: string) {
  f.fol.box(s, s * 0.6, s * 0.85, c, x, y, z).box(s * 0.6, s * 0.4, s * 0.55, shade(c, 1.12), x + s * 0.15, y + s * 0.45, z - s * 0.1);
}

/** Cara vertical de un escalón: `at` es su x (mira a +x) o su z (mira a +z); va de `a` a `b` a lo largo. */
export interface Face {
  top: number;
  at: number;
  a: number;
  b: number;
  facesX: boolean;
  /** Alto del suelo al pie de la cara, en un punto de su largo. */
  below: (u: number) => number;
  /** Cuánto pueden salir las rocas (poco donde hay prado al pie). */
  reach?: number;
  /** Tramos que quedan libres (escaleras, bancales). */
  skip?: (u: number) => boolean;
}

/**
 * Cornisas: bloques de roca que salen distinto de la cara, con su veta más
 * oscura y una mata de pasto en el borde; algunos asoman sobre el filo y
 * rompen la línea recta del escalón.
 */
export function crags(f: Fondo, face: Face, tone = toneAt(face.top)) {
  const { top, at, a, b, facesX, below, reach = 0.42, skip } = face;
  const slab = (len: number, h: number, out: number, c: string, u: number, y: number) => {
    const o = at + out / 2 - 0.03;
    if (facesX) f.b.box(out, h, len, c, o, y, u);
    else f.b.box(len, h, out, c, u, y, o);
  };
  for (let u0 = a + f.rnd(0, 0.35); u0 < b - 0.35; ) {
    const len = Math.min(f.rnd(0.55, 1.45), b - u0);
    const u = u0 + len / 2;
    u0 += len + f.rnd(-0.08, 0.2);
    const base = below(u);
    const rise = top - base;
    if (rise < 0.35 || skip?.(u)) continue;
    const out = f.rnd(0.12, reach);
    const crest = f.rand() < 0.3 ? f.rnd(0.06, Math.min(0.4, rise * 0.3)) : 0;
    const hi = crest ? top + crest : base + rise * f.rnd(0.45, 0.95);
    const c = f.pick(tone.rock);
    slab(len, hi - base, out, c, u, base);
    slab(len + 0.03, 0.07, out + 0.03, shade(c, 0.78), u, base + (hi - base) * f.rnd(0.25, 0.7));
    slab(len * f.rnd(0.55, 0.95), 0.1, out + 0.05, tone.grass, u + f.rnd(-0.1, 0.1), hi);
    if (!crest && rise > 0.9 && f.rand() < 0.3) {
      const [sx, sz] = facesX ? [at + out * 0.6, u] : [u, at + out * 0.6];
      shrub(f, sx, hi + 0.08, sz, f.rnd(0.32, 0.5), shade(tone.pine[1], 1.15));
    }
  }
}
