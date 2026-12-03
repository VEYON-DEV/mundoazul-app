import * as THREE from 'three';
import { BlockBatch, seeded } from '../blocks';

/*
 * La otra orilla de Ciudad Digital se arma en su propio marco, alineado con la
 * cámara de la isla: x hacia la derecha de la pantalla, z hacia la cámara (lo
 * lejano es z negativo) e y hacia arriba, con el centro de la isla en el origen.
 * La malla se gira al final (digital-background.ts), así que aquí cada fachada
 * mira a +z y las cajas quedan derechas (sin la cara de abajo).
 *
 * Todo va a mallas propias con su propia semilla: no toca el azar del kit ni la
 * variación de color de la malla cercana.
 */

/** Nivel del mar del mundo (environment.ts). */
export const SEA = -3.15;
/** Piso del paseo marítimo de la otra orilla. */
export const QUAY = -1.8;

/** Paleta de la otra orilla: piedra clara, cal, tejas y el turquesa de la isla. */
export const SH = {
  walls: ['#F7EEDD', '#FFFFFF', '#F1D9B4', '#F4C9A8', '#F2DFA0', '#D7E8EC', '#EED3C3', '#F6E6CE', '#E9B48F'],
  roofs: ['#C9653D', '#DB7B4E', '#B9573A', '#D06A43'],
  shutters: ['#1FA6B6', '#2F6FC0', '#3E8E5A', '#8C5A3C', '#127C8D'],
  doors: ['#6B4228', '#2F6FC0', '#1FA6B6', '#7A3B2E'],
  awnings: ['#2F6FC0', '#1FA6B6', '#F08A3C', '#C9653D'],
  glass: '#2E4A62',
  shade: '#5B4B40',
  frame: '#FBF6EC',
  sill: '#E9DDC4',
  plinth: '#CDBB98',
  rail: '#2B3A55',
  wall: '#D7C29C',
  wall2: '#C8B08A',
  pave: '#EADCC0',
  cornice: '#F1E6CF',
  rock: '#B49A7C',
  rock2: '#9E8670',
  wet: '#6E6152',
  sand: '#E9D3A6',
  foam: '#F4FBFF',
  turq: '#1FA6B6',
  deep: '#127C8D',
  azul: '#2F6FC0',
  pink: '#E0479E',
  leaf: '#4E9A4A',
  olive: '#8FA670',
  pine: '#3F7A45',
  cypress: '#2F6338',
  trunk: '#7A4E2D',
  warm: '#FFD98A',
} as const;

/** La bruma de la distancia: hacia este tono pálido y azulado. */
const HAZE = new THREE.Color('#C3CADB');
const mixed = new THREE.Color();

export class Coast {
  /** Todo lo fijo de la otra orilla. */
  readonly b: BlockBatch;
  /** Ventanas y faroles que brillan de noche (en la isla dormida, la malla fija). */
  readonly lit: BlockBatch;
  private readonly rand = seeded(9041);
  private readonly tints = new Map<string, string>();

  constructor(readonly asleep: boolean) {
    this.b = new BlockBatch({ jitter: 0.05, seed: 977, skipBottom: true, grey: asleep ? 0.55 : 0 });
    this.lit = asleep ? this.b : new BlockBatch({ skipBottom: true });
  }

  rnd(a: number, b: number): number {
    return a + this.rand() * (b - a);
  }

  chance(p: number): boolean {
    return this.rand() < p;
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rand() * list.length)]!;
  }

  /** Más lejos, más pálido: a partir del paseo marítimo y hasta un tercio de bruma en la loma de atrás. */
  haze(color: string, z: number): string {
    const t = (Math.round(Math.min(1, Math.max(0, (-z - 50) / 70)) * 8) / 8) * 0.34;
    if (t === 0) return color;
    const key = color + t;
    let out = this.tints.get(key);
    if (!out) {
      out = `#${mixed.set(color).lerp(HAZE, t).getHexString()}`;
      this.tints.set(key, out);
    }
    return out;
  }

  /** Caja apoyada en `y`, centrada en (x, z). */
  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number): this {
    this.b.box(w, h, d, this.haze(color, z), x, y, z);
    return this;
  }

  /** Caja centrada en (x, y, z) e inclinada (tejados, toldos, barandas de escalera). */
  tilt(w: number, h: number, d: number, color: string, x: number, y: number, z: number, rx: number, ry: number, rz: number): this {
    this.b.boxC(w, h, d, this.haze(color, z), x, y, z, rx, ry, rz);
    return this;
  }

  /** Ventana o farol encendido; apagado (vidrio oscuro) si la isla duerme. */
  glow(w: number, h: number, d: number, x: number, y: number, z: number, on: string = SH.warm): this {
    if (this.asleep) this.box(w, h, d, SH.glass, x, y, z);
    else this.lit.box(w, h, d, on, x, y, z);
    return this;
  }
}

/**
 * Escalinata de piedra con su pretil: sube de `y0` a `y1` desde (x, z), hacia
 * +x / -x (de costado a la cámara, se lee el zigzag) o hacia -z (se aleja).
 */
export function flight(c: Coast, x: number, z: number, y0: number, y1: number, dir: 'x+' | 'x-' | 'z-', width = 1.2) {
  const n = Math.max(2, Math.round((y1 - y0) / 0.3));
  const rise = (y1 - y0) / n;
  const run = 0.42;
  const s = dir === 'x-' ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const top = y0 + (i + 1) * rise;
    if (dir === 'z-') c.box(width, top - y0 + 0.6, run, SH.pave, x, y0 - 0.6, z - (i + 0.5) * run);
    else c.box(run, top - y0 + 0.6, width, SH.pave, x + s * (i + 0.5) * run, y0 - 0.6, z);
  }
  // Pretil inclinado del lado que da a la cámara (o a los dos lados si se aleja).
  const len = n * run;
  const slope = Math.atan2(y1 - y0, len);
  const mid = (y0 + y1) / 2 + 0.15;
  if (dir === 'z-') {
    for (const side of [-1, 1]) c.tilt(0.2, 0.75, Math.hypot(len, y1 - y0), SH.cornice, x + side * (width / 2 + 0.06), mid, z - len / 2, slope, 0, 0);
  } else {
    c.tilt(Math.hypot(len, y1 - y0), 0.75, 0.2, SH.cornice, x + (s * len) / 2, mid, z + width / 2 + 0.06, 0, 0, s * slope);
  }
}
