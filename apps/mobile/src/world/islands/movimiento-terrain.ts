import type { BlockBatch } from '../blocks';
import type { Kit } from '../kit';

/*
 * Suelo del Valle del Movimiento: la misma isla flotante del kit, pero con el
 * cauce del río tallado en la tierra. El río baja de la poza de la cascada,
 * pasa bajo el puente de piedra (Caminar) y cae por la orilla del frente.
 */

/** Rectángulo del piso [x0, z0, x1, z1], con x0 < x1 y z0 < z1. */
export type Rect = readonly [number, number, number, number];

/** Tramos del cauce, de la poza de la cascada a la orilla del frente (se tocan, no se pisan). */
const RIVER: readonly Rect[] = [
  [-5.6, -10.6, -1.6, -7.8], // poza al pie de la cascada
  [-3.6, -7.8, -1.4, -1.6],
  [-3.6, -1.6, 1.1, 0.6], // recodo con patos
  [-1.1, 0.6, 1.1, 7.6], // pasa bajo el puente
  [-3.6, 7.6, 1.1, 9.8], // recodo
  [-3.6, 9.8, -1.4, 15], // cae por la orilla
];

/** El agua queda bajo el pasto: el río se ve hundido entre sus orillas. */
export const WATER_Y = -0.55;
const BED_Y = -1.1;

/** Agua quieta, agua que cae y espuma (también para la cascada del fondo). */
export const WATER = '#3FB0E2';
export const FALL = '#A9E2F6';
export const FOAM = '#F4FCFF';
const BANK_STONES = ['#CFC3AE', '#B9AD98', '#DDD3C1'];

export const within = (r: Rect, x: number, z: number, pad = 0) => x > r[0] - pad && x < r[2] + pad && z > r[1] - pad && z < r[3] + pad;
export const inRiver = (x: number, z: number, pad = 0) => RIVER.some((r) => within(r, x, z, pad));

/** Resta un hueco a una lista de rectángulos (cada uno se parte en hasta cuatro). */
function carve(rects: readonly Rect[], hole: Rect): Rect[] {
  const out: Rect[] = [];
  const [hx0, hz0, hx1, hz1] = hole;
  for (const r of rects) {
    const [x0, z0, x1, z1] = r;
    if (hx0 >= x1 || hx1 <= x0 || hz0 >= z1 || hz1 <= z0) {
      out.push(r);
      continue;
    }
    if (hx0 > x0) out.push([x0, z0, hx0, z1]);
    if (hx1 < x1) out.push([hx1, z0, x1, z1]);
    const ax0 = Math.max(x0, hx0);
    const ax1 = Math.min(x1, hx1);
    if (hz0 > z0) out.push([ax0, z0, ax1, hz0]);
    if (hz1 < z1) out.push([ax0, hz1, ax1, z1]);
  }
  return out;
}

/**
 * Isla del valle: acantilado en capas como `Kit.base`, pasto en losas de 2 m
 * (su leve variación de tono se ve como un prado natural) y el cauce tallado.
 * `hidden` marca lo que queda bajo cerros y terrazas: ahí no van flores ni manchas.
 */
export function valleGround(k: Kit, top: string, patch: string, hidden: (x: number, z: number) => boolean) {
  const { b, size: s, half: h } = k;
  const r = () => k.rand();
  b.box(s, 1.0, s, '#B98552', 0, -2.1, 0);
  b.box(s - 0.4, 1.0, s - 0.4, '#8E8A84', 0, -3.1, 0);
  b.box(s + 1.6, 0.3, s + 1.6, '#EED9A4', 0, -3.25, 0);
  // Tierra bajo el pasto, tallada por el cauce (sus costados son las orillas).
  let soil: Rect[] = [[-h, -h, h, h]];
  for (const hole of RIVER) soil = carve(soil, hole);
  for (const [x0, z0, x1, z1] of soil) b.box(x1 - x0, -0.2 - BED_Y, z1 - z0, '#9B6B43', (x0 + x1) / 2, BED_Y, (z0 + z1) / 2);
  for (let gx = -h; gx < h; gx += 2) {
    for (let gz = -h; gz < h; gz += 2) {
      let tiles: Rect[] = [[gx, gz, gx + 2, gz + 2]];
      for (const hole of RIVER) tiles = carve(tiles, hole);
      for (const [x0, z0, x1, z1] of tiles) b.box(x1 - x0, 0.25, z1 - z0, top, (x0 + x1) / 2, -0.25, (z0 + z1) / 2);
    }
  }
  // Borde de pasto que cuelga y rocas en el acantilado (no donde cae el río).
  for (let i = 0; i < s * 3; i++) {
    const side = i % 4;
    const t = r() * s - h;
    const px = side === 0 ? -h - 0.05 : side === 1 ? h + 0.05 : t;
    const pz = side === 2 ? -h - 0.05 : side === 3 ? h + 0.05 : t;
    const w = 0.5 + r() * 0.6;
    const hh = 0.25 + r() * 0.3;
    const d = 0.5 + r() * 0.6;
    if (!inRiver(px, pz, 0.9)) b.box(w, hh, d, top, px, -0.35 - r() * 0.2, pz);
  }
  for (let i = 0; i < s * 2.2; i++) {
    const side = Math.floor(r() * 4);
    const t = r() * s - h;
    const sz = 0.7 + r() * 0.7;
    const px = side === 0 ? -h - 0.2 : side === 1 ? h + 0.2 : t;
    const pz = side === 2 ? -h - 0.2 : side === 3 ? h + 0.2 : t;
    const c = r() > 0.6 ? '#A8754A' : r() > 0.5 ? '#C99460' : '#9C978F';
    const y = -3 + r() * 2.2;
    if (!inRiver(px, pz, 1.2)) b.box(sz, sz, sz, c, px, y, pz);
  }
  // Manchas de pasto más claro y flores sueltas en el borde.
  for (let i = 0; i < s; i++) {
    const gx = Math.floor(r() * (s - 2)) - h + 1.5;
    const gz = Math.floor(r() * (s - 2)) - h + 1.5;
    if (!inRiver(gx, gz, 0.6) && !hidden(gx, gz)) b.box(1, 0.03, 1, patch, gx, 0, gz);
  }
  valleFlowers(k, b, s * 1.2, hidden);
}

/** Flores y matitas en la franja del borde (fuera del río y de lo que tapan los cerros). */
function valleFlowers(k: Kit, b: BlockBatch, n: number, hidden: (x: number, z: number) => boolean) {
  const h = k.half;
  for (let i = 0; i < n; i++) {
    const edge = h - 0.5 - k.rand() * 1.3;
    const a = k.rand() * Math.PI * 2;
    const fx = Math.max(-edge, Math.min(edge, Math.cos(a) * h));
    const fz = Math.max(-edge, Math.min(edge, Math.sin(a) * h));
    if (inRiver(fx, fz, 0.3) || hidden(fx, fz)) continue;
    if (k.rand() < 0.6) k.flower(b, fx, fz);
    else b.box(0.3, 0.16, 0.3, '#5AAE4E', fx, 0, fz).box(0.18, 0.12, 0.18, '#6CC05C', fx + 0.08, 0.14, fz - 0.05);
  }
}

/**
 * Agua del río: el cauce lleno hasta WATER_Y, piedras y juncos en las orillas,
 * destellos que brillan un poco (y más de noche) y la caída por el acantilado
 * del frente. `clear` dice dónde la orilla está libre (no sobre veredas).
 */
export function valleRiver(k: Kit, clear: (x: number, z: number) => boolean) {
  const { b } = k;
  for (const [x0, z0, x1, z1] of RIVER) b.box(x1 - x0, WATER_Y - BED_Y, z1 - z0, WATER, (x0 + x1) / 2, BED_Y, (z0 + z1) / 2);
  // Destellos: rayitas claras sobre el agua, en la malla de luces que siempre se ve (no si la isla duerme).
  const awake = k.autoLevel() >= 0;
  for (const [x0, z0, x1, z1] of awake ? RIVER : []) {
    const n = Math.round(((x1 - x0) * (z1 - z0)) / 3);
    for (let i = 0; i < n; i++) {
      const x = k.rnd(x0 + 0.3, x1 - 0.3);
      const z = k.rnd(z0 + 0.3, z1 - 0.3);
      const across = k.rand() < 0.5;
      k.glow(0).box(across ? 0.2 : 0.06, 0.01, across ? 0.06 : 0.2, i % 3 ? '#BDEEFF' : '#E6FAFF', x, WATER_Y + 0.004, z);
    }
  }
  // Piedras y juncos a lo largo de las orillas.
  for (const [x0, z0, x1, z1] of RIVER) {
    const wide = x1 - x0 > z1 - z0;
    const len = wide ? x1 - x0 : z1 - z0;
    for (let a = 0.4; a < len - 0.2; a += 0.9) {
      for (const side of [0, 1]) {
        const x = wide ? x0 + a : side ? x1 + 0.2 : x0 - 0.2;
        const z = wide ? (side ? z1 + 0.2 : z0 - 0.2) : z0 + a;
        if (inRiver(x, z) || !clear(x, z) || Math.max(Math.abs(x), Math.abs(z)) > k.half - 0.4) continue;
        const roll = k.rand();
        if (roll < 0.45) b.box(0.42, 0.18, 0.36, k.pick(BANK_STONES), x, 0, z);
        else if (roll < 0.7) b.box(0.05, 0.55, 0.05, '#4E9A3E', x, 0, z).box(0.05, 0.42, 0.05, '#6DB24C', x + 0.1, 0, z + 0.06).box(0.07, 0.14, 0.07, '#8A5A34', x, 0.5, z);
      }
    }
  }
  // Cae por la orilla del frente: cortina de agua con franjas de espuma.
  const [fx0, , fx1] = RIVER[RIVER.length - 1]!;
  const fx = (fx0 + fx1) / 2;
  const fw = fx1 - fx0 - 0.2;
  b.box(fw, WATER_Y + 3.0, 0.24, FALL, fx, -3.0, k.half + 0.12);
  for (const [y, w] of [[-0.75, 1], [-1.4, 0.7], [-2.1, 0.85], [-2.7, 0.6]] as const) b.box(fw * w, 0.1, 0.06, FOAM, fx + (k.rand() - 0.5) * 0.3, y, k.half + 0.26);
  b.box(fw + 0.8, 0.12, 0.7, FOAM, fx, -3.0, k.half + 0.45);
}
