import type { AvatarConfig } from '@mundoazul/shared';
import { type BlockBatch, shade } from '../blocks';
import { type Kit, place, VIEW } from '../kit';
import type { Activity } from '../person-anim';

/*
 * Base de la Plaza de los Vínculos: la plaza se arma girada de frente a la
 * cámara de la isla. `u` va hacia la derecha de la pantalla y `v` hacia quien
 * mira, así la escalinata, la mesa bajo el árbol y el barrio del fondo quedan
 * de frente, como en el boceto aprobado. Aquí van su paleta y piezas chicas.
 */

/** Giro de la plaza: la cámara de la isla la mira de frente. */
const TURN = Math.atan2(VIEW.x, VIEW.z);

/** Rosa, terracota y verde vivo, con piedra cálida y agua fresca de contraste. */
export const V = {
  stone: '#D9B98C',
  stoneDark: '#BF9A6C',
  stoneLight: '#EED8B4',
  grout: '#9C7A55',
  pave: ['#DDB07A', '#D3A26D', '#E6C08E', '#CB9764'],
  rose: '#E99AA3',
  salmon: '#EE9F80',
  cream: '#F7E6CB',
  butter: '#F3D58C',
  terra: '#C8643B',
  terraDark: '#A84C2C',
  terraLight: '#DD8150',
  leaf: ['#2C7F3E', '#3E9A47', '#58B04A', '#7CC651'],
  boug: ['#D6287A', '#EE5B9F', '#B81E62', '#F58CC0'],
  wood: '#9C6638',
  woodDark: '#6B4228',
  shutter: '#3F8E6F',
  glass: '#9FC2D8',
  warm: '#FFD27A',
  bulbs: ['#FFE08A', '#FFB86B', '#FFC9DA'],
  bulbOff: '#EDE5D3',
  water: '#58C3EE',
  waterGlow: '#8FDDF8',
} as const;

export type P3 = readonly [number, number, number];

/** Coloca piezas en la plaza girada (u, v) sobre las mallas del kit. */
export class Plaza {
  private readonly at: (u: number, v: number) => [number, number];
  /** Nivel de faroles, foquitos y agua: 0 (brillan desde el comienzo) o -1 si la isla duerme. */
  readonly lit: number;

  constructor(
    readonly k: Kit,
    x: number,
    z: number,
  ) {
    this.at = place(x, z, TURN);
    // autoLevel es -1 en una isla dormida: ni luces ni gente (el kit igual la esconde bajo nubes).
    this.lit = k.autoLevel() < 0 ? -1 : 0;
  }

  /** La isla está abierta: tiene gente. */
  get awake(): boolean {
    return this.lit >= 0;
  }

  /** Punto de la isla que corresponde a (u, v). */
  pt(u: number, v: number): [number, number] {
    return this.at(u, v);
  }

  /** Giro de algo que mira hacia (du, dv) dentro de la plaza. */
  face(du: number, dv: number): number {
    return TURN + Math.atan2(du, dv);
  }

  /** Caja con base en `y`; `turn` la gira sobre sí misma. */
  box(w: number, h: number, d: number, color: string, u: number, y: number, v: number, turn = 0, batch: BlockBatch = this.k.b): this {
    const [x, z] = this.at(u, v);
    batch.box(w, h, d, color, x, y, z, TURN + turn);
    return this;
  }

  /** Caja de follaje: se mece con el viento. */
  leaf(w: number, h: number, d: number, color: string, u: number, y: number, v: number, turn = 0): this {
    return this.box(w, h, d, color, u, y, v, turn, this.k.fol);
  }

  /** Caja que se enciende con su nivel (-1: siempre apagada). */
  light(w: number, h: number, d: number, u: number, y: number, v: number, level: number, on: string, off: string, turn = 0): this {
    this.box(w, h, d, off, u, y, v, turn);
    if (level >= 0) this.box(w + 0.03, h + 0.03, d + 0.03, on, u, y - 0.015, v, turn, this.k.glow(level));
    return this;
  }

  /** Letrero de píxeles de frente a la cámara. */
  pixels(rows: readonly string[], pal: Record<string, string>, u: number, y: number, v: number, px: number) {
    const [x, z] = this.at(u, v);
    this.k.pixels(rows, pal, x, y, z, px, TURN, undefined, 0.04);
  }

  /** Vecino quieto a la altura `y`, mirando hacia (du, dv). Dormida no se arma: no se vería y ocuparía memoria. */
  npc(u: number, v: number, y: number, look: readonly [number, number], activity: Activity, senior = true, extra: Partial<AvatarConfig> = {}) {
    if (!this.awake) return;
    const [x, z] = this.at(u, v);
    this.k.npc(x, z, this.face(look[0], look[1]), activity, senior, extra).root.position.y = y;
  }
}

/** Piso de baldosas cálidas con junta; `dim` oscurece las que quedan a la sombra. */
export function paving(p: Plaza, u0: number, u1: number, v0: number, v1: number, y: number, dim?: (u: number, v: number) => boolean) {
  p.box(u1 - u0, 0.04, v1 - v0, V.grout, (u0 + u1) / 2, y, (v0 + v1) / 2);
  for (let u = u0 + 0.5; u < u1; u += 1) {
    for (let v = v0 + 0.5; v < v1; v += 1) {
      const c = p.k.pick(V.pave);
      p.box(0.93, 0.05, 0.93, dim?.(u, v) ? shade(c, 0.84) : c, u, y, v);
    }
  }
}

/** Escalinata que sube hacia el fondo (−v) desde `y0`; cada peldaño con su borde claro para verlo bien. */
export function stairs(p: Plaza, u: number, v: number, width: number, n: number, rise: number, run: number, y0: number) {
  for (let i = 0; i < n; i++) {
    const top = y0 + (i + 1) * rise;
    p.box(width, top - y0, run, i % 2 ? V.stone : shade(V.stone, 0.95), u, y0, v - (i + 0.5) * run);
    p.box(width, 0.03, 0.1, V.stoneLight, u, top - 0.02, v - i * run - 0.05);
  }
}

/** Mata de buganvilla: hojas y brácteas fucsias que se mecen. */
export function bougainvillea(p: Plaza, u: number, y: number, v: number, s = 1) {
  const k = p.k;
  p.leaf(0.9 * s, 0.6 * s, 0.8 * s, k.pick(V.leaf.slice(0, 2)), u, y, v);
  for (let i = 0; i < 4; i++) {
    p.leaf(0.4 * s, 0.32 * s, 0.4 * s, V.boug[i]!, u + k.rnd(-0.35, 0.35) * s, y + k.rnd(0.2, 0.5) * s, v + k.rnd(-0.2, 0.45) * s);
  }
}

/** Maceta de barro con una mata florida. */
export function pot(p: Plaza, u: number, v: number, y = 0, bloom: string = V.boug[1]) {
  p.box(0.62, 0.5, 0.62, V.terra, u, y, v).box(0.72, 0.1, 0.72, V.terraLight, u, y + 0.45, v);
  p.box(0.5, 0.35, 0.5, V.leaf[1], u, y + 0.55, v).box(0.22, 0.18, 0.22, bloom, u + 0.12, y + 0.82, v + 0.1).box(0.18, 0.16, 0.18, '#FFFFFF', u - 0.14, y + 0.78, v - 0.06);
}

/** Farolito colgado de un cordón (de una rama, un dintel o un alero) a la altura `y`. */
export function hangingLantern(p: Plaza, u: number, y: number, v: number, level: number, drop = 0.4) {
  p.box(0.03, drop, 0.03, V.woodDark, u, y - drop, v).box(0.24, 0.06, 0.24, V.woodDark, u, y - drop - 0.04, v);
  p.light(0.2, 0.26, 0.2, u, y - drop - 0.3, v, level, V.warm, '#E9D9B5');
}

/** Poste de madera con su farolito. */
export function lanternPost(p: Plaza, u: number, v: number, y: number, level: number) {
  p.box(0.14, 2.0, 0.14, V.woodDark, u, y, v).box(0.5, 0.08, 0.1, V.woodDark, u + 0.2, y + 1.95, v);
  hangingLantern(p, u + 0.38, y + 1.95, v, level, 0.12);
}

/** Guirnalda de foquitos entre dos puntos [u, y, v] que cuelga en curva. */
export function garland(p: Plaza, a: P3, b: P3, level: number, sag = 0.45) {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.max(4, Math.round(len / 0.5));
  const turn = Math.atan2(b[0] - a[0], b[2] - a[2]);
  const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag, a[2] + (b[2] - a[2]) * t];
  for (let i = 1; i <= n; i++) {
    const q0 = at((i - 1) / n);
    const q = at(i / n);
    p.box(0.03, 0.03, len / n, V.woodDark, (q0[0] + q[0]) / 2, (q0[1] + q[1]) / 2, (q0[2] + q[2]) / 2, turn);
    if (i < n) p.light(0.14, 0.16, 0.14, q[0], q[1] - 0.18, q[2], level, V.bulbs[i % V.bulbs.length]!, V.bulbOff);
  }
}

/** Ciprés angosto del barrio. */
export function cypress(p: Plaza, u: number, v: number, y: number, h = 3.2) {
  p.box(0.22, 0.5, 0.22, V.woodDark, u, y, v);
  [0.95, 0.85, 0.7, 0.5, 0.28].forEach((w, i) => p.leaf(w, h / 5 + 0.05, w, i % 2 ? '#3A7F48' : '#2D6B3D', u, y + 0.4 + (i * h) / 5, v));
}
