import { shade } from '../blocks';
import type { Fondo, Part } from './vinculos-background';

/*
 * Casas del barrio de la otra orilla: cada una con su zócalo, imposta,
 * ventanas con dintel y alféizar (el vidrio queda hundido), puertas con
 * marco, balcones de fierro con flores, chimeneas y tejados de cuatro tipos
 * (cuatro aguas, dos aguas de lado o de frente, azotea con pretil). Algunas
 * llevan soportales o una galería arriba. Medidas en metros de la isla.
 */

export const WALLS = ['#F5EBDC', '#F2D7AE', '#EBB28E', '#E8A2A6', '#F7F1E8', '#E6C27C', '#DC946C', '#CFE0DE'] as const;
export const ROOFS = ['#C8643B', '#A84C2C', '#DD8150', '#B9583A'] as const;
const SHUTTERS = ['#3F8E6F', '#3E6FA0', '#7C9A4A', '#2F6F8F'] as const;
export const STONE = '#EED8B4';
export const WOOD = '#6B4228';
export const IRON = '#3B383F';
const GLASS = '#4E5F73';
const SHADOW = '#6A5040';
const FLOWERS = ['#D6287A', '#EE5B9F', '#F58CC0', '#FFFFFF'] as const;
/** Alto de cada piso. */
export const FLOOR = 1.5;

export type Roof = 'hip' | 'gable' | 'front' | 'flat';

export interface Casa {
  /** Centro de la planta y altura del suelo donde se apoya. */
  u: number;
  v: number;
  y: number;
  w: number;
  d: number;
  floors: 1 | 2 | 3;
  wall: string;
  roof: Roof;
  roofColor?: string;
  /** Giro sobre sí misma; negativo muestra el costado derecho, el que da al sol. */
  turn?: number;
  balcony?: boolean;
  /** Galería abierta en el último piso (casa torre). */
  loggia?: boolean;
  /** Soportales en la planta baja. */
  arcade?: boolean;
  chimney?: boolean;
  /** Buganvilla que trepa por una esquina. */
  vine?: boolean;
}

/** Una cara de la casa: (ancho a lo largo, alto, saliente, color, posición a lo largo, y, salida desde la cara). */
const faceOf = (part: Part, axis: 'front' | 'side', at: number): Part =>
  axis === 'front' ? (w, h, d, c, a, y, o) => part(w, h, d, c, a, y, at + o) : (w, h, d, c, a, y, o) => part(d, h, w, c, at + o, y, -a);

export function casa(f: Fondo, c: Casa) {
  const part = f.local(c.u, c.v, c.turn ?? 0);
  const { w, d, y } = c;
  const h = c.floors * FLOOR;
  const trim = shade(c.wall, 0.8);
  part(w, h, d, c.wall, 0, y, 0);
  part(w + 0.08, 0.34, d + 0.08, trim, 0, y, 0);
  part(w + 0.1, 0.1, d + 0.1, STONE, 0, y + h - 0.1, 0);
  if (c.floors > 1) part(w + 0.06, 0.07, d + 0.06, STONE, 0, y + FLOOR - 0.04, 0);

  const front = faceOf(part, 'front', d / 2);
  const side = faceOf(part, 'side', w / 2);
  const cols = Math.max(1, Math.round((w - 0.4) / 1.05));
  const xs = Array.from({ length: cols }, (_, i) => -w / 2 + (w / cols) * (i + 0.5));
  const shutters = f.chance(0.6) ? f.pick(SHUTTERS) : undefined;
  const doorAt = c.arcade ? -1 : Math.floor(f.rnd(0, cols));

  if (c.arcade) arcade(front, w, y, c.wall);
  else xs.forEach((x, i) => (i === doorAt ? door(front, x, y, f.chance(0.5)) : opening(f, front, x, y + 0.5, shutters)));
  for (let fl = 1; fl < c.floors; fl++) {
    const top = fl === c.floors - 1;
    if (top && c.loggia) loggia(front, w, y + fl * FLOOR, c.wall);
    else xs.forEach((x) => opening(f, front, x, y + fl * FLOOR + 0.42, shutters, c.balcony && fl === 1));
  }
  if (c.balcony && c.floors > 1) balcony(f, front, Math.min(w - 0.4, cols > 1 ? w * 0.7 : 1.1), y + FLOOR);
  // El costado que da al sol: una ventana por piso.
  if (d > 1.7) for (let fl = 0; fl < c.floors; fl++) opening(f, side, 0, y + fl * FLOOR + 0.48, fl > 0 ? shutters : undefined);

  roof(f, part, c, y + h);
  if (c.vine) {
    const s = f.chance(0.5) ? -1 : 1;
    for (let i = 0; i < 3; i++) front(0.5 - i * 0.08, 0.5, 0.2, i % 2 ? '#3E9A47' : f.pick(FLOWERS.slice(0, 3)), s * (w / 2 - 0.2), y + h - 0.55 - i * 0.55, 0.08);
  }
}

/** Ventana con dintel y alféizar claros (el vidrio queda hundido) y, a veces, postigos. */
function opening(f: Fondo, face: Part, x: number, y: number, shutters?: string, tall = false) {
  const hh = tall ? 0.95 : 0.6;
  const yy = tall ? y - 0.38 : y;
  face(0.62, 0.07, 0.14, STONE, x, yy - 0.07, 0.06);
  face(0.6, 0.08, 0.09, STONE, x, yy + hh, 0.03);
  f.pane(face, 0.44, hh, 0.05, x, yy, 0.01, GLASS);
  if (shutters && !tall) for (const s of [-1, 1]) face(0.13, hh, 0.05, shutters, x + s * 0.31, yy, 0.04);
}

/** Puerta de madera con marco de piedra y peldaño; a veces con remate de arco. */
function door(face: Part, x: number, y: number, arched: boolean) {
  face(0.84, 0.1, 0.3, STONE, x, y, 0.15);
  face(0.7, arched ? 1.24 : 1.12, 0.05, STONE, x, y, 0.02);
  face(0.5, 1.02, 0.07, WOOD, x, y + 0.02, 0.02);
  if (arched) face(0.3, 0.12, 0.07, WOOD, x, y + 1.04, 0.02);
}

/** Balcón: losa, baranda de fierro y jardinera florida. */
function balcony(f: Fondo, face: Part, bw: number, y: number) {
  face(bw, 0.08, 0.5, STONE, 0, y, 0.25);
  face(bw, 0.36, 0.05, IRON, 0, y + 0.08, 0.48);
  face(bw - 0.1, 0.14, 0.14, f.pick(FLOWERS), 0, y + 0.42, 0.44);
}

/** Soportales: fondo en sombra, pilares de piedra y arcos escalonados entre ellos. */
function arcade(face: Part, w: number, y: number, wall: string) {
  const n = Math.max(2, Math.round(w / 1.0));
  const gap = (w - 0.2) / n;
  face(w - 0.2, 1.25, 0.05, SHADOW, 0, y + 0.02, 0.01);
  for (let i = 0; i <= n; i++) face(0.2, 1.3, 0.24, STONE, -w / 2 + 0.1 + i * gap, y, 0.12);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.1 + (i + 0.5) * gap;
    face(gap - 0.2, 0.14, 0.2, wall, x, y + 1.16, 0.1);
    face(gap * 0.45, 0.1, 0.2, wall, x - gap * 0.22, y + 1.06, 0.1);
    face(gap * 0.2, 0.1, 0.2, wall, x + gap * 0.32, y + 1.06, 0.1);
  }
  face(w + 0.1, 0.1, 0.3, STONE, 0, y + 1.3, 0.12);
}

/** Galería del último piso: hueco en sombra, pilarcitos y antepecho. */
function loggia(face: Part, w: number, y: number, wall: string) {
  face(w - 0.4, 1.0, 0.05, SHADOW, 0, y + 0.3, 0.01);
  face(w - 0.3, 0.32, 0.1, wall, 0, y, 0.05);
  for (const t of [-1 / 3, 0, 1 / 3]) face(0.16, 1.0, 0.12, STONE, t * (w - 0.4), y + 0.3, 0.06);
  for (const t of [-0.5, 0.5]) face(0.16, 1.0, 0.12, STONE, t * (w - 0.4), y + 0.3, 0.06);
}

/** Tejado: cuatro aguas, dos aguas (cumbrera de lado o de frente) o azotea con pretil y algo encima. */
function roof(f: Fondo, part: Part, c: Casa, y: number) {
  const { w, d } = c;
  const tile = c.roofColor ?? f.pick(ROOFS);
  const light = shade(tile, 1.12);
  if (c.roof === 'flat') {
    part(w + 0.12, 0.34, 0.1, c.wall, 0, y, d / 2);
    for (const s of [-1, 1]) part(0.1, 0.34, d, c.wall, s * (w / 2), y, 0);
    part(w + 0.12, 0.34, 0.1, c.wall, 0, y, -d / 2);
    part(w + 0.16, 0.06, 0.16, STONE, 0, y + 0.34, d / 2);
    rooftop(f, part, c, y);
    return;
  }
  const steps: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const shrink = i === 0 ? -0.36 : i * 0.62;
    const lw = c.roof === 'gable' ? w + 0.36 : w - shrink;
    const ld = c.roof === 'front' ? d + 0.36 : d - shrink;
    if (lw < 0.3 || ld < 0.3) break;
    steps.push([lw, ld]);
  }
  steps.forEach(([lw, ld], i) => part(lw, 0.22, ld, i % 2 ? light : tile, 0, y + i * 0.22, 0));
  // Cumbrera más oscura en los tejados a dos aguas.
  const top = y + steps.length * 0.22;
  if (c.roof === 'gable') part(w + 0.42, 0.08, 0.22, shade(tile, 0.78), 0, top, 0);
  if (c.roof === 'front') part(0.22, 0.08, d + 0.42, shade(tile, 0.78), 0, top, 0);
  if (c.chimney ?? f.chance(0.45)) {
    const cx = (f.chance(0.5) ? -1 : 1) * w * 0.26;
    part(0.3, top - y + 0.4, 0.3, shade(c.wall, 0.92), cx, y, -d * 0.15);
    part(0.42, 0.08, 0.42, STONE, cx, top + 0.4, -d * 0.15);
  }
}

/** Lo que hay en una azotea: tanque de agua, pérgola con parra, caseta de la escalera o macetas. */
function rooftop(f: Fondo, part: Part, c: Casa, y: number) {
  const { w, d } = c;
  const kind = f.pick(['tank', 'pergola', 'booth', 'pots'] as const);
  if (kind === 'tank') {
    part(0.5, 0.5, 0.5, '#F1EFE8', w * 0.25, y, -d * 0.2);
    part(0.56, 0.06, 0.56, '#3E6FA0', w * 0.25, y + 0.5, -d * 0.2);
  }
  if (kind === 'pergola') {
    for (const s of [-1, 1]) part(0.08, 0.9, 0.08, WOOD, s * w * 0.3, y, d * 0.25);
    part(w * 0.7, 0.08, d * 0.7, WOOD, 0, y + 0.9, 0);
    part(w * 0.5, 0.18, d * 0.5, '#4E9A45', w * 0.05, y + 0.96, -0.05);
  }
  if (kind === 'booth') {
    part(0.9, 0.85, 0.9, c.wall, -w * 0.22, y, -d * 0.15);
    part(1.0, 0.08, 1.0, STONE, -w * 0.22, y + 0.85, -d * 0.15);
    part(0.34, 0.6, 0.04, WOOD, -w * 0.22, y, -d * 0.15 + 0.47);
  }
  if (kind === 'pots') for (const s of [-1, 0, 1]) part(0.3, 0.32, 0.3, s ? '#5AA24E' : f.pick(FLOWERS), s * w * 0.3, y, d * 0.3);
}
