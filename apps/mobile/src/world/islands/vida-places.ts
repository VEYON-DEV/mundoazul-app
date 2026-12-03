import type { BlockBatch } from '../blocks';
import { C, type Kit } from '../kit';
import { pot, veg } from './vida-huerta';

/*
 * Los tres lugares del Jardín de la Vida, grandes y reconocibles de cerca:
 * comer bien (la cocina de la huerta), tomar agua (la fuente de piedra con su
 * arroyo) y descansar (el rincón bajo la pérgola florida).
 */

const WATER = '#5BB8E8';
const SPLASH = '#D8F6FF';
const BOUGAINVILLEA = ['#E0479E', '#F28AB0', '#C2338A', '#E86BB5'];

/** Comer bien: cocina de huerta bajo una pérgola con parra, mesa servida y cajones de cosecha. Centro en (x, z). */
export function harvestKitchen(k: Kit, x: number, z: number) {
  const { b } = k;
  for (let i = 0; i < 9; i++) b.box(0.6, 0.12, 3.4, i % 2 ? '#C9A27A' : '#BF946A', x - 2.4 + i * 0.6, 0, z);
  // Pérgola de madera cubierta de parra con racimos.
  for (const [dx, dz] of [[-2.5, -1.5], [2.5, -1.5], [-2.5, 1.5], [2.5, 1.5]] as const) b.box(0.22, 2.6, 0.22, '#8A5A34', x + dx, 0.12, z + dz);
  for (const dz of [-1.5, 1.5]) b.box(5.6, 0.2, 0.2, '#6B4228', x, 2.6, z + dz);
  for (let sx = -2.4; sx <= 2.41; sx += 0.6) {
    b.box(0.12, 0.12, 3.6, '#8A5A34', x + sx, 2.8, z);
    for (const dz of [-1.2, 1.1]) b.box(0.28, 0.14, 0.4 + k.rand() * 0.3, k.pick(['#4E9F45', '#6CBF52', '#5DB352']), x + sx + (k.rand() - 0.5) * 0.2, 2.9, z + dz + (k.rand() - 0.5) * 0.3);
  }
  for (const [dx, dz] of [[-1.8, 1.4], [-0.6, 1.5], [0.8, 1.4], [1.9, 1.5], [-1.2, -0.2], [0.2, 0.4]] as const) {
    b.box(0.34, 0.26, 0.12, '#4E9F45', x + dx, 2.4, z + dz).box(0.18, 0.26, 0.18, '#7B4FA8', x + dx + 0.06, 2.16, z + dz);
  }

  // Mesa larga servida: el plato saludable al centro, frutas, pan y una jarra de agua.
  const tx = x - 1.0;
  const tz = z - 0.3;
  b.box(2.8, 0.1, 1.0, '#A0703F', tx, 0.74, tz);
  for (const [dx, dz] of [[-1.25, -0.4], [1.25, -0.4], [-1.25, 0.4], [1.25, 0.4]] as const) b.box(0.1, 0.62, 0.1, '#6B4228', tx + dx, 0.12, tz + dz);
  b.box(2.6, 0.08, 0.36, '#A0703F', tx, 0.38, tz - 0.85).box(2.6, 0.26, 0.06, '#6B4228', tx, 0.12, tz - 0.85);
  healthyPlate(b, tx, 0.84, tz + 0.05);
  for (const dx of [-1.0, 1.0]) b.box(0.34, 0.03, 0.34, C.white, tx + dx, 0.84, tz - 0.15).box(0.16, 0.06, 0.16, dx < 0 ? '#E5484D' : '#6CC24A', tx + dx, 0.87, tz - 0.15);
  b.box(0.44, 0.12, 0.44, '#C79A5B', tx - 0.75, 0.84, tz + 0.25).box(0.14, 0.14, 0.14, '#F59E0B', tx - 0.8, 0.94, tz + 0.2).box(0.14, 0.14, 0.14, '#E5484D', tx - 0.66, 0.96, tz + 0.3);
  b.box(0.5, 0.16, 0.22, '#D9A066', tx + 0.85, 0.84, tz + 0.25);
  b.box(0.16, 0.3, 0.16, '#BDEBFF', tx + 0.45, 0.84, tz + 0.3).box(0.08, 0.14, 0.08, '#E8FAFF', tx + 0.62, 0.84, tz + 0.12);
  k.npc(tx - 0.5, tz - 0.85, 0, 'sit').root.position.y = 0.24;

  // Mesada de la cocina con la olla humeante; la cocinera delante, recibiendo a quien llega.
  const cx = x + 1.5;
  const cz = z - 0.2;
  b.box(1.8, 0.8, 0.7, '#B5653A', cx, 0.12, cz).box(1.9, 0.08, 0.8, '#E2CFA8', cx, 0.92, cz);
  b.box(0.5, 0.34, 0.5, '#5B5F66', cx + 0.4, 1.0, cz).box(0.56, 0.05, 0.56, '#3D4148', cx + 0.4, 1.34, cz);
  k.puffs(cx + 0.4, 1.42, cz);
  b.box(0.6, 0.04, 0.34, '#C79A5B', cx - 0.45, 1.0, cz + 0.05);
  veg(b, 'zanahoria', cx - 0.6, 1.04, cz + 0.05);
  b.box(0.16, 0.16, 0.16, '#E5484D', cx - 0.3, 1.04, cz);
  k.npc(cx, cz + 0.8, 0, 'talk', true, { top: 'mandil', topColor: '#FFFFFF' }).root.position.y = 0.12;

  // Cajones de cosecha al frente, a los dos lados de la llegada.
  crate(b, x - 2.2, 0, z + 2.2, '#E5484D');
  crate(b, x - 1.5, 0, z + 2.3, '#6CC24A');
  crate(b, x - 1.85, 0.42, z + 2.25, '#F28C28');
  crate(b, x + 2.5, 0, z + 2.1, '#FCD34D');
  b.box(0.6, 0.42, 0.6, '#F28C28', x + 3.1, 0, z + 2.5).box(0.08, 0.14, 0.08, '#5B8C3A', x + 3.1, 0.42, z + 2.5);
}

/** Plato grande dividido: mitad verduras, un cuarto de granos y un cuarto de proteína. */
function healthyPlate(b: BlockBatch, x: number, y: number, z: number) {
  b.box(0.92, 0.04, 0.6, C.white, x, y, z).box(0.6, 0.04, 0.92, C.white, x, y, z).box(0.8, 0.045, 0.8, '#F4F6F8', x, y, z);
  b.box(0.36, 0.08, 0.62, '#5DBB4C', x - 0.18, y + 0.04, z).box(0.14, 0.08, 0.14, '#E5484D', x - 0.24, y + 0.1, z - 0.14).box(0.12, 0.06, 0.2, '#F28C28', x - 0.12, y + 0.1, z + 0.16);
  b.box(0.3, 0.07, 0.28, '#F2C14E', x + 0.18, y + 0.04, z - 0.16).box(0.3, 0.07, 0.28, '#D9A066', x + 0.18, y + 0.04, z + 0.16);
}

/** Cajón de madera lleno de una cosecha. */
function crate(b: BlockBatch, x: number, y: number, z: number, crop: string) {
  b.box(0.66, 0.36, 0.48, '#B98552', x, y, z).box(0.7, 0.06, 0.06, '#8B5A3C', x, y + 0.14, z + 0.24);
  for (const [dx, dz] of [[-0.18, -0.1], [0.04, 0.08], [0.2, -0.08], [-0.1, 0.1]] as const) b.box(0.16, 0.14, 0.16, crop, x + dx, y + 0.32, z + dz);
}

/**
 * Tomar agua: fuente de piedra con azulejos y un caño que llena el bebedero;
 * el agua rebalsa por un arroyo de dos saltos hasta el estanque de nenúfares.
 * (x, z) es donde flota la marca de la estación; el pilar queda detrás y el caño mira a +z.
 */
export function drinkingFountain(k: Kit, x: number, z: number) {
  const { b } = k;
  const glow = k.glow(0);
  k.tiles(x + 1.0, z + 1.4, 3.6, 2.8, '#E9DCC0', '#DCCBA8', 0.7);
  // Pilar con remate escalonado y panel de azulejos.
  b.box(1.9, 0.3, 1.0, '#CDB48A', x, 0, z - 0.6).box(1.7, 1.95, 0.8, '#E2CFA8', x, 0.3, z - 0.6);
  b.box(2.0, 0.18, 1.0, '#D8C29A', x, 2.25, z - 0.6).box(1.3, 0.18, 0.7, '#E2CFA8', x, 2.43, z - 0.6).box(0.6, 0.2, 0.4, '#D8C29A', x, 2.61, z - 0.6);
  b.box(0.92, 0.92, 0.04, '#1F4E9E', x, 1.22, z - 0.19);
  k.pixels(['BWBWB', 'WBBBW', 'BBWBB', 'WBBBW', 'BWBWB'], { B: '#2F6FD0', W: '#F4F8FF' }, x, 1.3, z - 0.15, 0.15);
  b.box(0.16, 0.16, 0.44, '#C99A4B', x, 0.95, z - 0.02).box(0.1, 0.1, 0.1, '#C99A4B', x, 1.11, z - 0.1);
  glow.box(0.12, 0.55, 0.12, '#BDEBFF', x, 0.42, z + 0.2);
  // Bebedero: borde de piedra, agua y un vaso con jarra para servirse.
  const bx = x - 0.3;
  const bz = z + 0.4;
  for (const dz of [-0.5, 0.5]) b.box(1.6, 0.5, 0.18, '#D8C29A', bx, 0, bz + dz);
  for (const dx of [-0.72, 0.72]) b.box(0.18, 0.5, 1.0, '#D8C29A', bx + dx, 0, bz);
  b.box(1.3, 0.05, 0.84, WATER, bx, 0.38, bz);
  for (const [dx, dz] of [[0.2, -0.1], [-0.3, 0.2], [0.35, 0.25]] as const) glow.box(0.12, 0.02, 0.06, SPLASH, x + dx, 0.44, bz + dz);
  b.box(0.12, 0.2, 0.12, '#E8FAFF', bx + 0.72, 0.5, bz + 0.36).box(0.2, 0.32, 0.2, '#3E78C9', bx + 0.72, 0.5, bz - 0.2).box(0.08, 0.08, 0.1, '#3E78C9', bx + 0.86, 0.68, bz - 0.2);

  // Arroyo: sale por el costado, baja en dos saltos y llega al estanque.
  const sx = x - 1.6;
  stream(k, sx, z + 0.3, z + 2.2, 0.28);
  stream(k, sx, z + 2.2, z + 4.1, 0.15);
  glow.box(0.18, 0.12, 0.3, '#BDEBFF', bx - 0.85, 0.38, bz);
  pond(k, x + 0.1, z + 5.8, sx);
}

/** Tramo del arroyo a lo largo de z (de z0 a z1) con el agua a la altura `y`; cae al final. */
function stream(k: Kit, x: number, z0: number, z1: number, y: number) {
  const { b } = k;
  const len = z1 - z0;
  const mid = (z0 + z1) / 2;
  b.box(1.0, y, len, '#A8B6A0', x, 0, mid).box(0.72, 0.04, len, WATER, x, y - 0.02, mid);
  for (const dx of [-0.5, 0.5]) b.box(0.22, y + 0.14, len, '#D8C29A', x + dx, 0, mid);
  const glow = k.glow(0);
  glow.box(0.7, y, 0.05, '#CFF3FF', x, 0.02, z1 + 0.02).box(0.8, 0.06, 0.16, SPLASH, x, 0.02, z1 + 0.12);
  glow.box(0.1, 0.02, 0.18, SPLASH, x - 0.12, y + 0.01, mid).box(0.08, 0.02, 0.12, SPLASH, x + 0.16, y + 0.01, mid + len * 0.3);
}

/** Estanque con borde de piedra, nenúfares con flor y juncos. Centro en (x, z); el arroyo entra por el norte en `inlet`. */
function pond(k: Kit, x: number, z: number, inlet: number, w = 4.6, d = 3.2) {
  const { b } = k;
  const glow = k.glow(0);
  const rock = () => k.pick(['#D8C29A', '#C4A97F', '#E2CFA8']);
  b.box(w + 0.5, 0.06, d + 0.5, '#CDB48A', x, 0, z).box(w, 0.06, d, WATER, x, 0.02, z);
  for (let a = -w / 2; a < w / 2; a += 0.55) {
    const px = x + a + 0.27;
    if (Math.abs(px - inlet) > 0.6) b.box(0.5, 0.16 + k.rand() * 0.1, 0.28, rock(), px, 0, z - (d + 0.3) / 2);
    b.box(0.5, 0.16 + k.rand() * 0.1, 0.28, rock(), px, 0, z + (d + 0.3) / 2);
  }
  for (let a = -d / 2; a < d / 2; a += 0.55) for (const s of [-1, 1]) b.box(0.28, 0.16 + k.rand() * 0.1, 0.5, rock(), x + (s * (w + 0.3)) / 2, 0, z + a + 0.27);
  for (const [dx, dz, flower] of [[-1.2, -0.5, '#F7C6DD'], [0.3, 0.3, ''], [-0.6, 1.0, C.white], [1.4, -0.7, ''], [1.0, 0.9, '#F28AB0']] as const) {
    b.box(0.5, 0.03, 0.46, '#4FA84A', x + dx, 0.07, z + dz);
    if (flower) b.box(0.18, 0.12, 0.18, flower, x + dx + 0.06, 0.1, z + dz).box(0.08, 0.06, 0.08, '#FCD34D', x + dx + 0.06, 0.2, z + dz);
  }
  for (const [dx, dz] of [[-2.1, -0.9], [-2.0, -0.6], [-1.9, 1.3], [2.1, 1.2]] as const) b.box(0.05, 0.7, 0.05, '#5E9E3A', x + dx, 0, z + dz).box(0.08, 0.2, 0.08, '#7A4E2D', x + dx, 0.6, z + dz);
  for (const [dx, dz] of [[0.2, -0.4], [-0.8, 0.4], [1.6, 0.2]] as const) glow.box(0.1, 0.02, 0.2, SPLASH, x + dx, 0.09, z + dz);
}

/**
 * Descansar: pérgola cubierta de buganvilla con farolitos tibios, sofá con
 * cojines, mesita con té y el perro echado en la alfombra. Mira al frente (+z).
 */
export function restingNook(k: Kit, x: number, z: number) {
  const { b } = k;
  k.tiles(x, z, 3.6, 2.8, '#EFE2C6', '#E2D2B0', 0.7);
  for (const [dx, dz] of [[-1.7, -1.3], [1.7, -1.3], [-1.7, 1.3], [1.7, 1.3]] as const) b.box(0.2, 2.5, 0.2, '#A0703F', x + dx, 0.05, z + dz);
  for (const dz of [-1.3, 1.3]) b.box(4.0, 0.18, 0.18, '#8A5A34', x, 2.55, z + dz);
  for (let sx = -1.8; sx <= 1.81; sx += 0.6) b.box(0.07, 0.08, 3.0, '#B98552', x + sx, 2.73, z);
  // Buganvilla: una cortina florida detrás del sofá y por los postes de atrás; el techo queda abierto para verlo.
  for (let fx = -1.8; fx <= 1.81; fx += 0.3) {
    b.box(0.3, 0.22, 0.34, k.pick(BOUGAINVILLEA), x + fx, 2.7 + k.rand() * 0.12, z - 1.3 + (k.rand() - 0.5) * 0.3);
    const h = 0.5 + k.rand() * 0.9;
    b.box(0.26, h, 0.14, k.rand() < 0.3 ? '#4E9F45' : k.pick(BOUGAINVILLEA), x + fx, 2.55 - h, z - 1.44);
  }
  for (const dx of [-1.7, 1.7]) {
    for (let i = 0; i < 7; i++) b.box(0.24, 0.26, 0.24, i % 2 ? '#4E9F45' : k.pick(BOUGAINVILLEA), x + dx + (i % 2 ? 0.1 : -0.08), 0.2 + i * 0.34, z - 1.38);
    b.box(0.26, 0.22, 0.26, k.pick(BOUGAINVILLEA), x + dx, 2.3, z + 1.36).box(0.2, 0.2, 0.2, '#4E9F45', x + dx + 0.1, 2.1, z + 1.4);
  }
  for (const [dx, dz] of [[-1.5, 1.1], [1.3, 1.2], [-0.6, -0.5], [0.8, 0.1], [-1.2, 0.3]] as const) b.box(0.32, 0.18, 0.34, k.pick(BOUGAINVILLEA), x + dx, 2.8, z + dz);
  // Farolitos tibios colgados del travesaño del frente (siempre encendidos).
  for (const dx of [-1.1, 0, 1.1]) {
    b.box(0.03, 0.16, 0.03, '#3D3026', x + dx, 2.4, z + 1.3).box(0.22, 0.05, 0.22, '#4A3020', x + dx, 2.36, z + 1.3);
    k.light(0.16, 0.22, 0.16, x + dx, 2.14, z + 1.3, 0, '#FFC870', '#E8D9B8');
  }

  // Sofá de madera con cojines, mesita con té, alfombra y el perro echado.
  const sz = z - 0.75;
  b.box(2.6, 0.26, 0.9, '#8A5A34', x, 0.05, sz).box(2.4, 0.16, 0.78, '#F3E7D3', x, 0.31, sz + 0.04);
  b.box(2.6, 0.62, 0.22, '#8A5A34', x, 0.05, sz - 0.36).box(2.4, 0.4, 0.14, '#F3E7D3', x, 0.47, sz - 0.24);
  for (const dx of [-1.2, 1.2]) b.box(0.22, 0.56, 0.9, '#8A5A34', x + dx, 0.05, sz);
  for (const [dx, c] of [[-0.8, '#4F7FCF'], [0.05, '#A9C4EE'], [0.8, '#4F7FCF']] as const) b.box(0.5, 0.42, 0.14, c, x + dx, 0.47, sz - 0.12);
  k.npc(x + 0.35, sz + 0.12, 0, 'sit', true, { top: 'cardigan', topColor: '#9C7BD0', hairColor: '#D9D9DE' }).root.position.y = 0.25;
  b.box(2.8, 0.02, 1.6, '#E9EEF8', x, 0.05, z + 0.75);
  for (const dz of [-0.6, -0.2, 0.2, 0.6]) b.box(2.8, 0.025, 0.12, '#4F7FCF', x, 0.05, z + 0.75 + dz);
  b.box(1.2, 0.08, 0.62, '#A0703F', x - 0.2, 0.4, z + 0.55);
  for (const dx of [-0.75, 0.35]) b.box(0.08, 0.35, 0.5, '#6B4228', x + dx, 0.05, z + 0.55);
  b.box(0.12, 0.12, 0.12, C.white, x + 0.05, 0.48, z + 0.5).box(0.22, 0.18, 0.18, '#E8D9C4', x - 0.35, 0.48, z + 0.62).box(0.36, 0.1, 0.26, '#3E8C8A', x - 0.6, 0.48, z + 0.45);
  pot(b, x - 0.05, 0.48, z + 0.72, 0.4, '#F28AB0');
  dog(b, x + 1.15, z + 1.0);
  pot(b, x - 2.1, 0, z + 1.5, 1.2, '#F28AB0');
  pot(b, x + 2.1, 0, z + 1.5, 1.0, '#FCD34D');
  pot(b, x + 2.1, 0, z - 1.0, 1.3);
}

/** Perro dorado echado, mirando a la derecha (+x). */
function dog(b: BlockBatch, x: number, z: number) {
  b.box(0.72, 0.28, 0.34, '#D9A44E', x, 0.05, z).box(0.32, 0.3, 0.3, '#E2B260', x + 0.46, 0.12, z);
  b.box(0.16, 0.12, 0.16, '#E9C27A', x + 0.66, 0.16, z).box(0.06, 0.06, 0.06, '#2B2B2B', x + 0.74, 0.25, z);
  for (const dz of [-0.13, 0.13]) b.box(0.08, 0.18, 0.08, '#B98540', x + 0.44, 0.3, z + dz).box(0.26, 0.08, 0.1, '#D9A44E', x + 0.36, 0.05, z + dz * 1.6);
  b.box(0.3, 0.08, 0.08, '#C99545', x - 0.48, 0.2, z + 0.06);
}
