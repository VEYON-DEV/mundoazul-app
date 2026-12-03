import type { BlockBatch } from '../blocks';
import { type Far, pickR, rnd, veil } from './mente-background-kit';

/*
 * Árboles de la lejanía: varias siluetas (copa redonda, pino en pisos, ciprés,
 * glicina violeta con racimos, parasol de copa plana y matas) para que el
 * bosque del fondo no sea una fila de árboles iguales. Cada uno lleva pocas
 * piezas medianas que se leen de lejos; el velo los aclara según la distancia.
 */

export type Species = 'copa' | 'pino' | 'cipres' | 'glicina' | 'parasol' | 'mata';

const BARK = ['#7A4B29', '#86562F', '#6B4426'];
const LEAF = ['#3F9A4E', '#58B35A', '#4C8F3E'];
const LEAF_LIT = ['#86CF6B', '#9BD877'];
const PINE = ['#2F7A55', '#3A8C5E', '#2B6E4E'];
const PINE_LIT = '#5AAE72';
const CYPRESS = ['#2E6E4C', '#357A52'];
const VIOLET = ['#8E6BDB', '#9C79E6', '#A98AEC'];
const VIOLET_LIT = ['#CDB8F7', '#C7A5F6'];
const OLIVE = ['#6E9E3E', '#88B54A', '#7AA845'];
const ROCK = ['#B7A68C', '#A89679', '#C2B298', '#9E8E76'];
const MOSS = ['#6FAE48', '#86C25A'];

/** Especie al azar: más copas y pinos, glicinas violetas salpicadas (lo propio de este bosque). */
export function species(f: Far, violet = 0.24): Species {
  const t = f.r();
  if (t < violet) return 'glicina';
  return pickR(f, ['copa', 'copa', 'pino', 'pino', 'cipres', 'parasol', 'mata'] as const);
}

/**
 * Dónde va el tronco y las dos copas principales cuando el árbol ocupa el lugar
 * de uno de antes en las mallas del kit (con los dos verdes que sorteó el kit).
 */
export interface KitSlot {
  b: BlockBatch;
  fol: BlockBatch;
  leaf: readonly [string, string];
}

/**
 * Árbol lejano con base en (x, y, z), de escala `s`; `haze` es su velo (0 cerca … 1 lejos).
 * Con `slot`, el tronco y las dos copas principales van a esas mallas (una caja
 * y dos, siempre) y el resto de su silueta a las de la lejanía ('mata' no tiene tronco: no va con `slot`).
 * Devuelve la altura de la copa.
 */
export function farTree(f: Far, kind: Species, x: number, y: number, z: number, s: number, haze: number, slot?: KitSlot): number {
  const v = (c: string) => veil(c, haze);
  const { fol } = f;
  const b = slot?.b ?? f.b;
  const main = slot?.fol ?? f.fol;
  const leaf = (i: 0 | 1) => slot?.leaf[i] ?? pickR(f, LEAF);
  const j = rnd(f, -0.12, 0.12) * s;
  switch (kind) {
    case 'copa': {
      const t = 0.9 * s;
      b.box(0.24 * s, t + 0.2, 0.24 * s, v(pickR(f, BARK)), x, y, z);
      main.box(1.6 * s, 1.0 * s, 1.45 * s, v(leaf(0)), x, y + t, z);
      main.box(1.05 * s, 0.75 * s, 1.0 * s, v(leaf(1)), x + 0.2 * s + j, y + t + 0.85 * s, z - 0.1 * s);
      fol.box(0.8 * s, 0.6 * s, 0.75 * s, v(pickR(f, LEAF)), x - 0.55 * s, y + t + 0.3 * s, z + 0.35 * s);
      fol.box(0.6 * s, 0.4 * s, 0.6 * s, v(pickR(f, LEAF_LIT)), x - 0.05 * s, y + t + 1.55 * s, z + 0.05 * s);
      return y + t + 1.95 * s;
    }
    case 'pino': {
      const t = 0.55 * s;
      b.box(0.2 * s, t + 0.3, 0.2 * s, v(pickR(f, BARK)), x, y, z);
      const tiers = [1.45, 1.1, 0.78, 0.46];
      tiers.forEach((w, i) => (i < 2 ? main : fol).box(w * s, 0.5 * s, w * s, v(i === 3 ? PINE_LIT : pickR(f, PINE)), x + (i % 2 ? j : 0), y + t + i * 0.46 * s, z));
      fol.box(0.18 * s, 0.4 * s, 0.18 * s, v(PINE_LIT), x, y + t + 1.84 * s, z);
      return y + t + 2.24 * s;
    }
    case 'cipres': {
      b.box(0.18 * s, 0.4, 0.18 * s, v(pickR(f, BARK)), x, y, z);
      main.box(0.72 * s, 1.9 * s, 0.68 * s, v(pickR(f, CYPRESS)), x, y + 0.3, z);
      main.box(0.46 * s, 0.6 * s, 0.44 * s, v(PINE_LIT), x + j * 0.5, y + 0.3 + 1.9 * s, z);
      fol.box(0.5 * s, 0.7 * s, 0.5 * s, v(pickR(f, CYPRESS)), x + 0.22 * s, y + 0.3 + 0.5 * s, z + 0.2 * s);
      return y + 0.3 + 2.5 * s;
    }
    case 'glicina': {
      const t = 1.0 * s;
      b.box(0.26 * s, t + 0.2, 0.26 * s, v(pickR(f, BARK)), x, y, z);
      main.box(1.9 * s, 0.7 * s, 1.7 * s, v(pickR(f, VIOLET)), x, y + t, z);
      main.box(1.2 * s, 0.55 * s, 1.1 * s, v(pickR(f, VIOLET_LIT)), x + j, y + t + 0.7 * s, z - 0.1 * s);
      // Racimos colgando por el frente y los lados.
      for (const [dx, dz, l] of [[-0.75, 0.7, 0.7], [0.15, 0.8, 0.95], [0.8, 0.45, 0.6]] as const) {
        fol.box(0.16 * s, l * s, 0.16 * s, v(pickR(f, VIOLET)), x + dx * s, y + t - l * s, z + dz * s);
      }
      return y + t + 1.25 * s;
    }
    case 'parasol': {
      const t = 1.5 * s;
      b.box(0.2 * s, t + 0.1, 0.2 * s, v(pickR(f, BARK)), x, y, z);
      main.box(2.1 * s, 0.38 * s, 1.8 * s, v(slot?.leaf[0] ?? pickR(f, OLIVE)), x, y + t, z);
      main.box(1.3 * s, 0.32 * s, 1.15 * s, v(slot?.leaf[1] ?? pickR(f, LEAF_LIT)), x - j, y + t + 0.38 * s, z + 0.1 * s);
      fol.box(0.7 * s, 0.22 * s, 0.6 * s, v(pickR(f, LEAF_LIT)), x + 0.2 * s, y + t + 0.7 * s, z);
      return y + t + 0.7 * s;
    }
    case 'mata': {
      fol.box(1.0 * s, 0.55 * s, 0.9 * s, v(pickR(f, OLIVE)), x, y, z);
      fol.box(0.7 * s, 0.45 * s, 0.6 * s, v(pickR(f, LEAF)), x + 0.35 * s, y + 0.35 * s, z - 0.15 * s);
      return y + 0.8 * s;
    }
  }
}

/** Raíz que baja por la cara de la ladera desde un árbol de la orilla, con musgo. */
export function farRoot(f: Far, x: number, top: number, z: number, along: 'x' | 'z', haze: number) {
  const len = Math.min(top, rnd(f, 0.8, 1.6));
  const [w, d] = along === 'x' ? [0.16, 0.14] : [0.14, 0.16];
  f.b.box(w, len, d, veil(pickR(f, BARK), haze), x, top - len, z);
  f.b.box(w + 0.06, 0.1, d + 0.06, veil(pickR(f, MOSS), haze), x, top - 0.1, z);
}

/** Peñascos con musgo (de uno a tres, girados). */
export function farBoulders(f: Far, x: number, y: number, z: number, s: number, haze: number) {
  const n = 1 + Math.floor(f.r() * 3);
  for (let i = 0; i < n; i++) {
    const w = rnd(f, 0.35, 0.7) * s;
    const h = w * rnd(f, 0.6, 0.95);
    const [px, pz] = [x + rnd(f, -0.35, 0.35) * s, z + rnd(f, -0.2, 0.2) * s];
    const ry = rnd(f, 0, 1.4);
    f.b.box(w, h, w * 0.85, veil(pickR(f, ROCK), haze), px, y, pz, ry);
    if (f.r() < 0.6) f.b.box(w * 0.8, 0.07, w * 0.68, veil(pickR(f, MOSS), haze), px, y + h, pz, ry);
  }
}
