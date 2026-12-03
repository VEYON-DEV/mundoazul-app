import { C, type Kit, place, type Pt } from '../kit';

/*
 * Suelo del Bosque de la Mente: la isla flotante del kit con un arroyo tallado
 * en el pasto. Nace en la poza de la cascada del mirador, pasa bajo el puente
 * de la entrada y cae por la orilla derecha de la isla. Los tramos son
 * rectángulos que se tocan sin pisarse: una caja de agua por tramo, y las
 * orillas son el corte del pasto y la tierra, con piedras y musgo.
 */

/** Rectángulo del piso [x0, z0, x1, z1], con x0 < x1 y z0 < z1. */
type Rect = readonly [number, number, number, number];

/** Tramos del arroyo, de la poza al pie del mirador hasta la caída por la orilla (x = 15). */
const STREAM: readonly Rect[] = [
  [-5.4, -3.9, -3.6, -1.8], // poza al pie de la cascada
  [-5.0, -1.8, -3.4, 0.6],
  [-4.4, 0.6, -2.2, 2.0],
  [-2.2, 1.0, 0.2, 2.8],
  [0.2, 1.6, 3.6, 3.0], // bajo el puente de la entrada
  [3.6, 1.5, 6.0, 2.9],
  [6.0, 1.9, 7.6, 3.6],
  [7.6, 2.2, 9.2, 4.0],
  [8.2, 4.0, 10.2, 5.8],
  [9.2, 5.8, 11.2, 7.6],
  [10.2, 7.6, 12.2, 9.4],
  [11.2, 9.4, 13.2, 11.2],
  [12.2, 11.2, 15, 12.8], // cae por la orilla
];

/** El agua queda bajo el pasto: el arroyo se ve hundido entre sus orillas. */
export const WATER_TOP = -0.42;
const BED_Y = -0.95;

export const WATER = '#43B8E6';
const WATER_HI = '#8EDDF5';
const FALL = '#BDEBFA';
const FOAM = '#F4FCFF';
const SPARK = '#9FF3E6';
const BANK = ['#CBBFA6', '#B9AC92', '#D8CDB6'];
export const MOSS = ['#6FAE48', '#86C25A'];

export const inStream = (x: number, z: number, pad = 0) =>
  STREAM.some(([x0, z0, x1, z1]) => x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad);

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
 * Isla con el cauce tallado: acantilado en capas como `Kit.base`, pasto y
 * tierra recortados por el arroyo. `keep` dice dónde pueden ir flores sueltas.
 */
export function bosqueGround(k: Kit, top: string, patch: string, keep: (x: number, z: number) => boolean) {
  const { b, size: s, half: h } = k;
  const r = () => k.rand();
  b.box(s, BED_Y + 1.1, s, '#9B6B43', 0, -1.1, 0);
  b.box(s, 1.0, s, '#B98552', 0, -2.1, 0);
  b.box(s - 0.4, 1.0, s - 0.4, '#8E8A84', 0, -3.1, 0);
  b.box(s + 1.6, 0.3, s + 1.6, '#EED9A4', 0, -3.25, 0);
  let land: Rect[] = [[-h, -h, h, h]];
  for (const hole of STREAM) land = carve(land, hole);
  for (const [x0, z0, x1, z1] of land) {
    const [w, d, cx, cz] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2];
    b.box(w, -0.25 - BED_Y, d, '#8E5F3A', cx, BED_Y, cz).box(w, 0.25, d, top, cx, -0.25, cz);
  }
  // Pasto que cuelga del borde y rocas del acantilado, salvo donde cae el arroyo.
  for (let i = 0; i < s * 3; i++) {
    const side = i % 4;
    const t = r() * s - h;
    const px = side === 0 ? -h - 0.05 : side === 1 ? h + 0.05 : t;
    const pz = side === 2 ? -h - 0.05 : side === 3 ? h + 0.05 : t;
    const [w, hh, d, y] = [0.5 + r() * 0.6, 0.25 + r() * 0.3, 0.5 + r() * 0.6, -0.35 - r() * 0.2];
    if (!inStream(px, pz, 0.9)) b.box(w, hh, d, top, px, y, pz);
  }
  for (let i = 0; i < s * 2.2; i++) {
    const side = Math.floor(r() * 4);
    const t = r() * s - h;
    const sz = 0.7 + r() * 0.7;
    const px = side === 0 ? -h - 0.2 : side === 1 ? h + 0.2 : t;
    const pz = side === 2 ? -h - 0.2 : side === 3 ? h + 0.2 : t;
    const c = r() > 0.6 ? '#A8754A' : r() > 0.5 ? '#C99460' : '#9C978F';
    const y = -3 + r() * 2.2;
    if (!inStream(px, pz, 1.2)) b.box(sz, sz, sz, c, px, y, pz);
  }
  for (let i = 0; i < s * 1.4; i++) {
    const gx = Math.floor(r() * (s - 2)) - h + 1.5;
    const gz = Math.floor(r() * (s - 2)) - h + 1.5;
    if (!inStream(gx, gz, 0.6)) b.box(1, 0.03, 1, patch, gx, 0, gz);
  }
  bosqueRimFlowers(k, b, s * 1.4, keep);
}

/** Flores y matitas en la franja del borde, fuera del arroyo y donde `keep` deja (también las que trae la esfera). */
export function bosqueRimFlowers(k: Kit, b: Kit['b'], n: number, keep: (x: number, z: number) => boolean) {
  const h = k.half;
  for (let i = 0; i < n; i++) {
    const edge = h - 0.5 - k.rand() * 1.3;
    const a = k.rand() * Math.PI * 2;
    const fx = Math.max(-edge, Math.min(edge, Math.cos(a) * h));
    const fz = Math.max(-edge, Math.min(edge, Math.sin(a) * h));
    if (inStream(fx, fz, 0.4) || !keep(fx, fz)) continue;
    if (k.rand() < 0.6) k.flower(b, fx, fz);
    else b.box(0.3, 0.16, 0.3, '#5AAE4E', fx, 0, fz).box(0.18, 0.12, 0.18, '#6CC05C', fx + 0.08, 0.14, fz - 0.05);
  }
}

/**
 * El agua: una caja por tramo, un brillo claro a lo largo, piedras con musgo
 * en las orillas (solo donde `bank` lo permite: no sobre el puente ni las
 * veredas), destellos que brillan un poco más de noche y la caída por la orilla.
 */
export function bosqueWater(k: Kit, bank: (x: number, z: number) => boolean) {
  const { b } = k;
  const awake = k.autoLevel() >= 0;
  for (const [x0, z0, x1, z1] of STREAM) {
    const [w, d, cx, cz] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2];
    b.box(w, WATER_TOP - BED_Y, d, WATER, cx, BED_Y, cz);
    const along = w > d;
    b.box(along ? w * 0.7 : 0.22, 0.03, along ? 0.22 : d * 0.7, WATER_HI, cx, WATER_TOP - 0.015, cz);
    // Orillas: piedras a medio salir del agua donde el tramo no sigue en otro.
    for (const [ex, ez, nx, nz, len] of [[x0, z0, 0, -1, w], [x0, z1, 0, 1, w], [x0, z0, -1, 0, d], [x1, z0, 1, 0, d]] as const) {
      for (let t = 0.3 + k.rand() * 0.3; t < len - 0.2; t += 0.62 + k.rand() * 0.3) {
        const px = nz ? ex + t : ex;
        const pz = nz ? ez : ez + t;
        if (inStream(px + nx * 0.2, pz + nz * 0.2) || !bank(px, pz)) continue;
        const sz = 0.34 + k.rand() * 0.28;
        const tall = 0.48 + k.rand() * 0.3;
        b.box(sz, tall, sz * (0.8 + k.rand() * 0.4), k.pick(BANK), px, WATER_TOP - 0.05, pz, k.rand() * 0.6);
        if (k.rand() < 0.45) b.box(sz * 0.8, 0.08, sz * 0.7, k.pick(MOSS), px, WATER_TOP - 0.05 + tall, pz);
      }
    }
    if (awake && k.rand() < 0.6) k.glow(0).box(0.1, 0.02, 0.1, SPARK, cx + (k.rand() - 0.5) * w * 0.6, WATER_TOP, cz + (k.rand() - 0.5) * d * 0.6);
  }
  // La caída por el acantilado de la derecha (se ve desde el archipiélago).
  bosqueFall(k, 15.1, 12.0, 1.5, WATER_TOP + 0.02, -2.95, Math.PI / 2);
}

/**
 * Cascada sobre una cara vertical que mira hacia +z local (girada `ry`):
 * lámina clara, chorros blancos y espuma al pie.
 */
export function bosqueFall(k: Kit, x: number, z: number, w: number, yTop: number, yBottom: number, ry = 0) {
  const at = place(x, z, ry);
  const box = (bw: number, bh: number, bd: number, c: string, lx: number, y: number, lz: number) => {
    const [px, pz] = at(lx, lz);
    k.b.box(bw, bh, bd, c, px, y, pz, ry);
  };
  box(w, yTop - yBottom, 0.14, FALL, 0, yBottom, 0);
  for (const lx of [-0.32, 0.05, 0.36]) box(0.08, (yTop - yBottom) * 0.9, 0.05, FOAM, lx * w, yBottom + 0.1, 0.08);
  for (const [lx, lz, s] of [[-0.35, 0.25, 0.3], [0.1, 0.35, 0.36], [0.4, 0.15, 0.26], [-0.05, 0.6, 0.22]] as const) {
    box(s, s * 0.6, s, FOAM, lx * w, yBottom - 0.04, lz);
  }
}

/** Puente de tablones de `a` a `c` (por él pasa la vereda), con barandas y faroles en las puntas. */
export function bosqueBridge(k: Kit, a: Pt, c: Pt) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const ry = Math.atan2(c[0] - a[0], c[1] - a[1]);
  const at = place((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, ry);
  const box = (w: number, h: number, d: number, col: string, lx: number, y: number, lz: number) => {
    const [px, pz] = at(lx, lz);
    k.b.box(w, h, d, col, px, y, pz, ry);
  };
  // Vigas de orilla a orilla y tablones a lo ancho, al ras de la vereda.
  for (const sx of [-0.6, 0.6]) box(0.18, 0.32, len, C.woodDark, sx, -0.3, 0);
  for (let lz = -len / 2 + 0.15; lz < len / 2 - 0.1; lz += 0.3) box(1.36, 0.08, 0.26, k.rand() < 0.5 ? '#B98250' : '#A86F3D', 0, -0.02, lz);
  for (const sx of [-0.66, 0.66]) {
    for (let lz = -len / 2 + 0.1; lz < len / 2; lz += (len - 0.2) / 3) box(0.12, 1.14, 0.12, C.woodDark, sx, -0.5, lz);
    box(0.08, 0.08, len - 0.1, C.wood, sx, 0.58, 0);
    box(0.06, 0.06, len - 0.1, C.wood, sx, 0.3, 0);
    // Farolitos en los postes de la punta de la entrada.
    const [lx, lz] = at(sx, len / 2 - 0.1);
    k.light(0.2, 0.24, 0.2, lx, 0.66, lz, k.autoLevel(), '#FFD98A');
  }
}
