import type { BlockBatch } from '../blocks';
import { groundAt, hazed, PADS, type Rand } from './vida-background-land';

/*
 * Árboles del fondo, en masas y no sueltos: cortavientos de cipreses junto a
 * caminos y lindes, olivares en los bancales altos, frutales en marco real en
 * los bajos, bosquetes oscuros en las lomas y pinares en las faldas del monte.
 */

type Spot = readonly [number, number];

/** Ciprés: columna oscura que se afina hacia la punta. */
function cypress(b: BlockBatch, x: number, y: number, z: number, h: number) {
  const c = (hex: string) => hazed(hex, z);
  b.box(0.22, 0.4, 0.22, c('#6B4A2E'), x, y, z);
  b.box(0.78, h * 0.42, 0.78, c('#2F6B3A'), x, y + 0.3, z);
  b.box(0.6, h * 0.32, 0.6, c('#357642'), x, y + 0.3 + h * 0.42, z);
  b.box(0.36, h * 0.2, 0.36, c('#3D8049'), x, y + 0.3 + h * 0.74, z);
}

/** Olivo: tronco torcido y copa ancha gris verdosa, en tres manchas. */
function olive(b: BlockBatch, rand: Rand, x: number, y: number, z: number, s: number) {
  const c = (hex: string) => hazed(hex, z);
  const lean = (rand() - 0.5) * 0.3;
  b.box(0.26 * s, 0.6 * s, 0.26 * s, c('#7A5A3E'), x, y, z).box(0.22 * s, 0.4 * s, 0.22 * s, c('#6E5036'), x + lean, y + 0.5 * s, z);
  b.box(1.5 * s, 0.6 * s, 1.2 * s, c('#8FA77A'), x + lean, y + 0.8 * s, z);
  b.box(0.9 * s, 0.45 * s, 0.8 * s, c('#A3B88C'), x + lean - 0.35 * s, y + 1.3 * s, z + 0.1 * s);
  b.box(0.8 * s, 0.4 * s, 0.7 * s, c('#7E9A6B'), x + lean + 0.45 * s, y + 1.15 * s, z - 0.2 * s);
}

const FRUIT = ['#F28C28', '#E5484D', '#FCD34D', '#F59E0B'];

/** Frutal: copa redonda con frutas que asoman. */
function fruitTree(b: BlockBatch, rand: Rand, x: number, y: number, z: number, s: number) {
  const c = (hex: string) => hazed(hex, z);
  const f = c(FRUIT[Math.floor(rand() * FRUIT.length)]!);
  b.box(0.22 * s, 0.6 * s, 0.22 * s, c('#7A4E2D'), x, y, z);
  b.box(1.2 * s, 0.8 * s, 1.2 * s, c('#4FA84A'), x, y + 0.55 * s, z).box(0.8 * s, 0.35 * s, 0.8 * s, c('#5DB352'), x, y + 1.35 * s, z);
  b.box(0.2, 0.2, 0.1, f, x + 0.3 * s, y + 0.95 * s, z + 0.62 * s);
}

/** Árbol de bosquete o pinar: copa oscura escalonada (lejos, pocas cajas). */
function woodTree(b: BlockBatch, rand: Rand, x: number, y: number, z: number, s: number, pine: boolean) {
  const c = (hex: string) => hazed(hex, z, 0.5);
  const dark = pine ? '#3F7048' : rand() < 0.5 ? '#4D8A4E' : '#5A9752';
  b.box(0.3 * s, 0.5 * s, 0.3 * s, c('#6B4A2E'), x, y, z);
  if (pine) b.box(1.3 * s, 1.0 * s, 1.3 * s, c(dark), x, y + 0.4 * s, z).box(0.8 * s, 0.9 * s, 0.8 * s, c('#4A7D52'), x, y + 1.4 * s, z).box(0.36 * s, 0.6 * s, 0.36 * s, c(dark), x, y + 2.3 * s, z);
  else b.box(1.7 * s, 1.1 * s, 1.5 * s, c(dark), x, y + 0.4 * s, z).box(1.1 * s, 0.6 * s, 1.0 * s, c('#66A35A'), x + 0.2 * s, y + 1.5 * s, z - 0.1 * s);
}

/** Lo que planta cada masa en un punto del suelo. */
type Plant = (b: BlockBatch, rand: Rand, x: number, y: number, z: number) => void;

/** Planta en marco (con un poco de desorden) dentro del rectángulo, saltando agua y explanadas. */
function mass(b: BlockBatch, rand: Rand, x0: number, z0: number, x1: number, z1: number, gap: number, plant: Plant, keep = 1) {
  for (let z = z0; z > z1; z -= gap * 0.85) {
    for (let x = x0 + (rand() - 0.5) * gap * 0.5; x < x1; x += gap * (0.8 + rand() * 0.45)) {
      if (rand() > keep) continue;
      const px = x + (rand() - 0.5) * gap * 0.35;
      const pz = z + (rand() - 0.5) * gap * 0.3;
      if (onPad(px, pz)) continue;
      const y = groundAt(px, pz);
      if (y === null || y < -2.2) continue;
      plant(b, rand, px, y, pz);
    }
  }
}

const onPad = (x: number, z: number) => Object.values(PADS).some((p) => Math.abs(x - p.x) < p.rx + 0.6 && Math.abs(z - p.z) < p.rz + 0.6);

/** Fila de cipreses entre dos puntos (cortaviento o linde). */
function windbreak(b: BlockBatch, rand: Rand, a: Spot, c: Spot, gap: number) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  for (let s = 0; s <= len; s += gap) {
    const x = a[0] + ((c[0] - a[0]) * s) / len;
    const z = a[1] + ((c[1] - a[1]) * s) / len;
    if (onPad(x, z)) continue;
    const y = groundAt(x, z);
    if (y === null || y < -2.2) continue;
    cypress(b, x, y, z, 2.6 + rand() * 1.4);
  }
}

export function groves(b: BlockBatch, rand: Rand) {
  const olives: Plant = (bb, r, x, y, z) => olive(bb, r, x, y, z, 0.9 + r() * 0.35);
  const fruits: Plant = (bb, r, x, y, z) => fruitTree(bb, r, x, y, z, 0.85 + r() * 0.3);
  const woods: Plant = (bb, r, x, y, z) => woodTree(bb, r, x, y, z, 1.3 + r() * 0.6, false);
  const pines: Plant = (bb, r, x, y, z) => woodTree(bb, r, x, y, z, 1.6 + r() * 0.7, true);

  // Olivares en los bancales altos de la ladera, a los dos lados de la balsa.
  mass(b, rand, -11.5, -42, -6.5, -50, 2.4, olives, 0.85);
  mass(b, rand, -30, -40, -22, -48, 2.6, olives, 0.8);
  mass(b, rand, -44, -30, -34, -40, 2.6, olives, 0.75);
  // Frutales en marco, abajo, cerca de la orilla y junto al cortijo.
  mass(b, rand, -8.6, -22.5, -3.6, -27, 2.0, fruits, 0.9);
  mass(b, rand, -27, -17, -21, -24, 2.0, fruits, 0.85);
  mass(b, rand, 24, -26, 32, -32, 2.2, fruits, 0.8);
  // Bosquetes en las lomas de detrás y pinares en las faldas de los montes.
  mass(b, rand, -36, -60, -20, -70, 3.6, woods, 0.65);
  mass(b, rand, 8, -62, 26, -72, 3.6, woods, 0.6);
  mass(b, rand, -60, -50, -48, -62, 4.0, woods, 0.5);
  mass(b, rand, -24, -84, 18, -100, 5.0, pines, 0.5);
  mass(b, rand, -70, -86, -40, -100, 5.4, pines, 0.4);
  mass(b, rand, 26, -86, 50, -100, 5.4, pines, 0.4);

  // Cortavientos: a lo largo del camino de la ladera y en las lindes de las parcelas.
  windbreak(b, rand, [-23, -22.4], [-14.5, -22.4], 1.3);
  windbreak(b, rand, [-31, -33.4], [-24.5, -31.2], 1.3);
  windbreak(b, rand, [-9.2, -35.4], [-1.6, -35.4], 1.25);
  windbreak(b, rand, [-26, -51.5], [-12, -52.5], 1.6);
  windbreak(b, rand, [-2, -54], [10, -56], 1.6);
  windbreak(b, rand, [17, -50.5], [24, -46], 1.3);
  // Cipreses sueltos que marcan el cortijo, la casona y la iglesia.
  for (const [x, z, h] of [[-16.9, -28.4, 3.6], [-7.6, -28.6, 3.2], [-2.0, -38.6, 3.8], [-9.4, -42.6, 3.4], [1.6, -44.4, 4.0], [9.0, -47.4, 3.6], [-25.2, -34.2, 3.2]] as const) {
    const y = groundAt(x, z);
    if (y !== null) cypress(b, x, y, z, h);
  }
}
