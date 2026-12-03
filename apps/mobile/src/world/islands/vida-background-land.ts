import * as THREE from 'three';
import type { BlockBatch } from '../blocks';

/*
 * Relieve del fondo del Jardín de la Vida, en coordenadas propias del fondo
 * (z negativo = más lejos de la cámara). Al otro lado del canal: una ladera de
 * bancales con parcelas de cultivo, acequias y una balsa; a la derecha la bahía
 * con su pueblo; detrás, lomas con bosquetes y, al final, los montes.
 * Todo son columnas que bajan hasta el mar, juntadas en tiras del mismo alto.
 */

export type Rand = () => number;

/** Explanada donde van casas y corrales: el suelo queda plano al alto del terreno en su centro. */
export interface Pad {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export const PADS = {
  cortijo: { x: -12.2, z: -30.2, rx: 4.4, rz: 3.0 },
  establo: { x: -19.6, z: -37.6, rx: 4.8, rz: 3.0 },
  casona: { x: -5.6, z: -40.4, rx: 3.4, rz: 2.8 },
  iglesia: { x: 5.2, z: -45.8, rx: 3.2, rz: 3.2 },
  balsa: { x: -15.0, z: -45.6, rx: 5.0, rz: 3.0 },
  palomar: { x: -26.4, z: -27.4, rx: 2.6, rz: 2.6 },
} as const satisfies Record<string, Pad>;
const PAD_LIST: readonly Pad[] = Object.values(PADS);

/** Dónde empieza la tierra (z de la orilla) para cada x: la bahía muerde la costa a la derecha. */
export function bayAt(x: number): number {
  return Math.max(0, 1 - ((x - 8) / 15) ** 2);
}
export function coastZ(x: number): number {
  const wobble = 2.2 * Math.sin(x * 0.23 + 0.6) + 1.3 * Math.sin(x * 0.61);
  const tails = (x < -50 ? (x + 50) * 0.7 : 0) + (x > 34 ? -(x - 34) * 0.9 : 0);
  return -13.6 - wobble - 22 * bayAt(x) ** 0.8 + tails;
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x: number, z: number, cx: number, cz: number, r: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

/** Alto del terreno sin escalonar (null = agua). */
function rawHeight(x: number, z: number): number | null {
  const c = coastZ(x);
  if (z > c) return null;
  const d = c - z;
  const bay = bayAt(x);
  let h = -3.05 + Math.min(d, 3) * 0.33;
  h += 4.4 * smooth(2, 22, d) * (1 - 0.4 * bay) + 1.8 * bump(x, z, 8, -52, 9);
  h += 2.4 * bump(x, z, -12, -40, 11) + 3.2 * bump(x, z, -44, -32, 12) + 1.6 * bump(x, z, 30, -36, 9);
  h += 3.0 * smooth(-46, -70, z) - 1.6 * bump(x, z, 2, -60, 12);
  h += 8.4 * smooth(-80, -104, z) * (0.8 + 0.2 * Math.sin(x * 0.07));
  h += 6.2 * bump(x, z, -30, -120, 16) + 7.6 * bump(x, z, 6, -128, 15) + 5.2 * bump(x, z, -72, -112, 16) + 5.8 * bump(x, z, 42, -116, 14);
  h += 2.4 * bump(x, z, -58, -128, 10) + 3.0 * bump(x, z, 22, -132, 9);
  h += (1.1 * Math.sin(x * 0.31 + z * 0.17) + 0.8 * Math.sin(x * 0.11 - z * 0.29)) * smooth(-20, -60, z);
  return h;
}

/* ---------- Rejillas: cerca bancales de 3 × 2,4; lejos columnas de 6 × 5 ---------- */

const NEAR = { x0: -51, x1: 39, z0: -12, z1: -57.6, sx: 3, sz: 2.4, step: 0.7 };
const FAR = { x0: -105, x1: 75, z0: -57.6, z1: -153.6, sx: 7.5, sz: 6, step: 1.3 };
/** Franja que ven las cámaras de cerca: ahí van hileras, remates y acequias. */
const SEEN = { x0: -34, x1: 24 };
type Grid = typeof NEAR;

const quant = (h: number, step: number) => Math.round(h / step) * step;

function padAt(x: number, z: number): Pad | undefined {
  return PAD_LIST.find((p) => Math.abs(x - p.x) <= p.rx && Math.abs(z - p.z) <= p.rz);
}

/** Alto de una explanada: el del terreno en su centro, escalonado como los bancales. */
export function padY(p: Pad): number {
  return quant(rawHeight(p.x, p.z) ?? 0, NEAR.step);
}

/** Alto de una celda de la rejilla (el que se ve), o null si es agua. */
function cellHeight(g: Grid, ix: number, iz: number): number | null {
  const x = g.x0 + (ix + 0.5) * g.sx;
  const z = g.z0 - (iz + 0.5) * g.sz;
  const pad = padAt(x, z);
  if (pad) return padY(pad);
  const h = rawHeight(x, z);
  if (h === null) return null;
  return h < -2.2 ? -2.6 : quant(h, g.step);
}

function gridOf(z: number): Grid {
  return z > NEAR.z1 ? NEAR : FAR;
}

/** Alto del suelo (encima de la losa) en (x, z); null en el agua o fuera del fondo. */
export function groundAt(x: number, z: number): number | null {
  const g = gridOf(z);
  const ix = Math.floor((x - g.x0) / g.sx);
  const iz = Math.floor((g.z0 - z) / g.sz);
  if (ix < 0 || iz < 0 || x >= g.x1 || z <= g.z1) return null;
  return cellHeight(g, ix, iz);
}

/* ---------- Parcelas y color ---------- */

interface Crop {
  top: string;
  /** Hileras: color, alto y separación (viña, lavanda, huerta…). */
  rows?: readonly [string, number];
  /** Riego: una acequia corre por el borde del bancal. */
  wet?: boolean;
}
const CROPS: readonly Crop[] = [
  { top: '#E2C56A' }, // trigo
  { top: '#D3B158' }, // cebada segada
  { top: '#8CC46A', wet: true }, // pasto de regadío
  { top: '#A97B52', rows: ['#8A5E3B', 0.14] }, // tierra arada
  { top: '#B08A5E', rows: ['#5E9A45', 0.42] }, // viña
  { top: '#A792D6', rows: ['#7E68BE', 0.34] }, // lavanda
  { top: '#7A5A3E', rows: ['#5FAE4E', 0.26], wet: true }, // huerta en hileras
  { top: '#6FB35A', wet: true }, // alfalfa
  { top: '#9C7B4E', rows: ['#F0C23A', 0.4] }, // girasoles
];
const WALLS = ['#BFA27A', '#B39468', '#C9AE85', '#B8996E'];
const SAND = '#E4D2A6';
const HAZE = new THREE.Color('#A9BCCB');
const tmp = new THREE.Color();

/** Aleja el color hacia la bruma azulada según la distancia (perspectiva aérea). */
export function hazed(hex: string, z: number, max = 0.42): string {
  const t = Math.min(max, Math.max(0, (-z - 50) / 220));
  return `#${tmp.set(hex).lerp(HAZE, t).getHexString()}`;
}

/** Parcela de cultivo de cada punto: semillas en rejilla corrida, así los bordes no quedan rectos. */
function cropAt(x: number, z: number): number {
  const cx = Math.floor(x / 9);
  const cz = Math.floor(z / 7.2);
  let best = 1e9;
  let id = 0;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const a = cx + i;
      const c = cz + j;
      const hsh = Math.sin(a * 127.1 + c * 311.7) * 43758.5453;
      const fr = hsh - Math.floor(hsh);
      const px = (a + 0.2 + fr * 0.6) * 9;
      const pz = (c + 0.2 + ((fr * 7.13) % 1) * 0.6) * 7.2;
      const dd = (x - px) ** 2 + ((z - pz) * 1.25) ** 2;
      if (dd < best) {
        best = dd;
        id = Math.floor(((fr * 31.7) % 1) * CROPS.length);
      }
    }
  }
  return id;
}

/* ---------- Construcción ---------- */

export function terrain(b: BlockBatch, rand: Rand) {
  build(b, rand, NEAR, true);
  build(b, rand, FAR, false);
  irrigation(b);
}

const FAR_GREENS = ['#7FA86A', '#73A062', '#8BAF72', '#6C9A5E'];
const ROCKS = ['#A99E88', '#B4A991', '#9E9580'];

/** Color de la cima de una celda lejana: pasto, monte bajo, roca arriba. */
function farTop(h: number, x: number, z: number, rand: Rand): string {
  if (h > 15.5 + Math.sin(x * 0.4) * 1.5) return ROCKS[Math.floor(rand() * ROCKS.length)]!;
  if (h > 11 && rand() < 0.35) return '#8E9A78';
  const crop = h < 7 && z > -80 ? CROPS[cropAt(x, z)]!.top : FAR_GREENS[Math.floor(rand() * FAR_GREENS.length)]!;
  return crop;
}

function build(b: BlockBatch, rand: Rand, g: Grid, near: boolean) {
  const cols = Math.round((g.x1 - g.x0) / g.sx);
  const rows = Math.round((g.z0 - g.z1) / g.sz);
  for (let iz = 0; iz < rows; iz++) {
    const z = g.z0 - (iz + 0.5) * g.sz;
    let ix = 0;
    while (ix < cols) {
      const h = cellHeight(g, ix, iz);
      const x = g.x0 + (ix + 0.5) * g.sx;
      if (h === null) {
        ix++;
        continue;
      }
      const pad = padAt(x, z);
      const key = pad ? -2 : h <= -2.6 ? -1 : near ? cropAt(x, z) : -3;
      let n = 1;
      while (ix + n < cols && cellHeight(g, ix + n, iz) === h && n < 8) {
        const nx = g.x0 + (ix + n + 0.5) * g.sx;
        const nk = padAt(nx, z) ? -2 : h <= -2.6 ? -1 : near ? cropAt(nx, z) : -3;
        if (nk !== key) break;
        n++;
      }
      const w = n * g.sx;
      const cx = g.x0 + ix * g.sx + w / 2;
      const front = iz > 0 ? cellHeight(g, ix + Math.floor(n / 2), iz - 1) : null;
      const step = front !== null && front < h - 0.1;
      if (near) nearRun(b, rand, cx, z, w, g.sz, h, key, step);
      else farRun(b, rand, cx, z, w, g.sz, h, step);
      ix += n;
    }
  }
}

/** Tira de bancal: muro de piedra, losa de cultivo, remate claro y las hileras del cultivo. */
function nearRun(b: BlockBatch, rand: Rand, cx: number, z: number, w: number, d: number, h: number, key: number, step: boolean) {
  const wall = hazed(WALLS[Math.floor(rand() * WALLS.length)]!, z);
  const crop = key >= 0 ? CROPS[key]! : undefined;
  // Sin escalón delante el muro no se ve: una sola columna del color del cultivo.
  if (crop && !step) b.box(w, h + 3.4, d, hazed(crop.top, z), cx, -3.4, z);
  else b.box(w, h + 3.4 - 0.14, d, wall, cx, -3.4, z);
  if (key === -1) {
    // Orilla: arena y piedras de la playa.
    b.box(w, 0.14, d, hazed(SAND, z), cx, h - 0.14, z);
    if (rand() < 0.55) b.box(0.7 + rand() * 0.6, 0.5 + rand() * 0.4, 0.6 + rand() * 0.4, hazed(ROCKS[Math.floor(rand() * 3)]!, z), cx + (rand() - 0.5) * w * 0.7, h - 0.2, z + d * 0.3);
    return;
  }
  if (key === -2) {
    b.box(w, 0.14, d, hazed('#D8C49A', z), cx, h - 0.14, z);
    return;
  }
  if (!crop) return;
  if (step) b.box(w - 0.06, 0.14, d - 0.06, hazed(crop.top, z), cx, h - 0.14, z);
  if (cx < SEEN.x0 || cx > SEEN.x1) return;
  if (step) b.box(w, 0.16, 0.26, hazed('#E6D6B0', z), cx, h - 0.1, z + d / 2 - 0.1);
  if (crop.rows) {
    const [c, hh] = crop.rows;
    for (const dz of [-0.55, 0.55]) b.box(w - 0.5, hh, 0.3, hazed(c, z), cx, h, z + dz);
  }
  // Acequia por el borde del bancal (agua que se ve como una raya celeste).
  if (crop.wet && step) b.box(w - 0.2, 0.06, 0.24, hazed('#63B8DE', z), cx, h - 0.02, z + d / 2 - 0.38);
}

/** Columna lejana: con escalón delante se ve su costado de tierra o roca bajo el pasto. */
function farRun(b: BlockBatch, rand: Rand, cx: number, z: number, w: number, d: number, h: number, step: boolean) {
  const top = hazed(farTop(h, cx, z, rand), z, 0.55);
  if (!step) {
    b.box(w, h + 3.4, d, top, cx, -3.4, z);
    return;
  }
  b.box(w, h + 3.4 - 0.3, d, hazed(h > 12 ? '#9C937E' : '#8C8A6C', z, 0.55), cx, -3.4, z);
  b.box(w + 0.02, 0.3, d + 0.02, top, cx, h - 0.3, z);
}

/** Acequia madre que baja de la balsa al mar, con sus saltos de agua en cada bancal, y la balsa. */
function irrigation(b: BlockBatch) {
  const x = -17.6;
  let prev: number | null = null;
  for (let z = -43.2; z < -13; z += 0.8) {
    const y = groundAt(x, z);
    if (y === null) break;
    b.box(0.5, 0.08, 0.86, '#5DB2DA', x, y - 0.04, z).box(0.16, 0.18, 0.86, '#D8C29A', x - 0.33, y - 0.04, z).box(0.16, 0.18, 0.86, '#D8C29A', x + 0.33, y - 0.04, z);
    if (prev !== null && prev > y + 0.05) b.box(0.5, prev - y, 0.1, '#8FD0EE', x, y, z - 0.42);
    prev = y;
  }
  // Balsa de riego en lo alto, con su murete.
  const y = padY(PADS.balsa);
  b.box(5.2, 0.08, 3.0, '#4FA3CC', -15.6, y - 0.02, -45.6);
  for (const s of [-1, 1]) b.box(5.6, 0.3, 0.22, '#CDB48A', -15.6, y - 0.08, -45.6 + s * 1.6).box(0.22, 0.3, 3.2, '#CDB48A', -15.6 + s * 2.7, y - 0.08, -45.6);
}

/** Camino de tierra: tramos cortos que siguen el suelo. Puntos en coordenadas del fondo. */
export function road(b: BlockBatch, pts: readonly (readonly [number, number])[], w: number, color: string) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1]!;
    const [bx, bz] = pts[i]!;
    const len = Math.hypot(bx - ax, bz - az);
    const r = Math.atan2(bx - ax, bz - az);
    for (let s = 0; s < len; s += 1.25) {
      const x = ax + ((bx - ax) * s) / len;
      const z = az + ((bz - az) * s) / len;
      const y = groundAt(x, z);
      if (y === null) continue;
      b.box(w, 0.07, 1.4, hazed(color, z), x, y - 0.02, z, r);
    }
  }
}
