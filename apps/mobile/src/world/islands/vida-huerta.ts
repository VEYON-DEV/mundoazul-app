import type { BlockBatch } from '../blocks';
import { C, type Kit } from '../kit';

/*
 * Plantas y piezas de huerta del Jardín de la Vida, hechas para verse de cerca.
 * Las plantas se paran sobre una altura `y` (las terrazas suben), a diferencia
 * de los cultivos del kit, que van siempre al ras del piso.
 */

export type Veg = 'lechuga' | 'col' | 'tomate' | 'zanahoria' | 'pimiento' | 'maiz' | 'fresa' | 'albahaca' | 'lavanda';

const LEAF = '#4FA84A';
const RED = '#E5484D';

/** Una planta de huerta sobre `y`. */
export function veg(b: BlockBatch, kind: Veg, x: number, y: number, z: number) {
  switch (kind) {
    case 'lechuga':
      b.box(0.38, 0.18, 0.38, '#6CC24A', x, y, z).box(0.26, 0.12, 0.26, '#A3E27F', x, y + 0.18, z);
      break;
    case 'col':
      b.box(0.44, 0.24, 0.44, '#5E9E78', x, y, z).box(0.3, 0.16, 0.3, '#9DD3AE', x, y + 0.24, z);
      break;
    case 'tomate':
      b.box(0.05, 1.0, 0.05, '#9A6A3E', x - 0.16, y, z).box(0.34, 0.56, 0.3, '#3E9B48', x, y + 0.2, z);
      b.box(0.15, 0.15, 0.15, RED, x + 0.12, y + 0.36, z + 0.1).box(0.13, 0.13, 0.13, '#F06A3C', x - 0.08, y + 0.6, z + 0.12);
      break;
    case 'zanahoria':
      b.box(0.14, 0.08, 0.14, '#F28C28', x, y, z).box(0.22, 0.24, 0.12, '#59B847', x, y + 0.08, z);
      break;
    case 'pimiento':
      b.box(0.32, 0.34, 0.32, '#3E8E45', x, y, z).box(0.12, 0.16, 0.12, '#F2B233', x + 0.14, y + 0.14, z + 0.12).box(0.12, 0.14, 0.12, RED, x - 0.12, y + 0.2, z + 0.1);
      break;
    case 'maiz':
      b.box(0.08, 1.4, 0.08, '#7CB342', x, y, z).box(0.36, 0.05, 0.1, '#8BC34A', x, y + 0.7, z).box(0.1, 0.05, 0.36, '#8BC34A', x, y + 1.0, z);
      b.box(0.12, 0.26, 0.12, '#FCD34D', x + 0.09, y + 0.8, z + 0.04);
      break;
    case 'fresa':
      b.box(0.32, 0.12, 0.3, LEAF, x, y, z).box(0.1, 0.1, 0.1, RED, x + 0.12, y + 0.04, z + 0.13).box(0.09, 0.09, 0.09, RED, x - 0.1, y + 0.06, z + 0.12);
      b.box(0.07, 0.04, 0.07, C.white, x - 0.04, y + 0.12, z - 0.06);
      break;
    case 'albahaca':
      b.box(0.28, 0.22, 0.28, '#3FA34D', x, y, z).box(0.18, 0.12, 0.18, '#79D36B', x, y + 0.22, z);
      break;
    case 'lavanda':
      b.box(0.3, 0.16, 0.3, '#86A877', x, y, z);
      for (const [dx, dz, h] of [[-0.08, 0.06, 0.36], [0.08, -0.04, 0.42], [0.02, 0.1, 0.3]] as const) b.box(0.07, h, 0.07, '#9B7BD8', x + dx, y + 0.12, z + dz);
      break;
  }
}

/** Cama de madera elevada sobre `y`, con dos filas de plantas a lo largo de x. */
export function raisedBed(b: BlockBatch, x: number, y: number, z: number, len: number, rows: readonly [Veg, Veg], step = 0.5) {
  b.box(len, 0.34, 1.0, '#9A6A3E', x, y, z).box(len + 0.08, 0.06, 0.12, '#B98552', x, y + 0.34, z + 0.48).box(len - 0.16, 0.04, 0.8, '#5E3A22', x, y + 0.32, z);
  for (let px = x - len / 2 + 0.32; px < x + len / 2 - 0.2; px += step) {
    veg(b, rows[0], px, y + 0.36, z - 0.2);
    veg(b, rows[1], px + step / 2, y + 0.36, z + 0.2);
  }
}

/** Capas del ciprés: ancho y tramo (fracción de la copa) de abajo hacia arriba. */
const CYPRESS = [[0.9, 0, 0.3], [0.84, 0.3, 0.55], [0.7, 0.55, 0.75], [0.5, 0.75, 0.92], [0.28, 0.92, 1]] as const;

/** Ciprés angosto: tronco fijo y copa en el follaje (se mece apenas arriba). */
export function cypress(k: Kit, x: number, y: number, z: number, h = 3.4) {
  k.b.box(0.22, 0.5, 0.22, C.trunk, x, y, z);
  const body = h - 0.4;
  CYPRESS.forEach(([w, from, to], i) => k.fol.box(w, (to - from) * body + 0.04, w, i % 2 ? '#3C7F4C' : '#2F6B42', x, y + 0.4 + from * body, z));
}

/** Girasol de cara al frente (+z). */
export function sunflower(b: BlockBatch, x: number, y: number, z: number, h = 1.5) {
  b.box(0.07, h, 0.07, '#5E9E3A', x, y, z).box(0.3, 0.06, 0.12, '#6CB84A', x, y + h * 0.5, z);
  b.box(0.5, 0.5, 0.08, '#FCC419', x, y + h - 0.1, z + 0.02).box(0.24, 0.24, 0.06, '#7A4E2D', x, y + h + 0.03, z + 0.08);
}

/** Maceta de barro con una mata o flores encima. */
export function pot(b: BlockBatch, x: number, y: number, z: number, s = 1, bloom?: string) {
  b.box(0.42 * s, 0.36 * s, 0.42 * s, '#C8734A', x, y, z).box(0.48 * s, 0.07 * s, 0.48 * s, '#D98A5C', x, y + 0.34 * s, z);
  b.box(0.5 * s, 0.36 * s, 0.5 * s, '#4FA84A', x, y + 0.4 * s, z);
  if (bloom) b.box(0.18 * s, 0.14 * s, 0.18 * s, bloom, x + 0.12 * s, y + 0.74 * s, z + 0.1 * s).box(0.16 * s, 0.12 * s, 0.16 * s, bloom, x - 0.14 * s, y + 0.68 * s, z - 0.08 * s);
}

/** Mata de margaritas o flores silvestres al ras del suelo. */
export function wildflowers(k: Kit, x: number, z: number, w: number, d: number, colors: readonly string[], step = 0.42) {
  let i = 0;
  for (let fx = -w / 2; fx <= w / 2; fx += step) {
    for (let fz = -d / 2; fz <= d / 2; fz += step) {
      const jx = (k.rand() - 0.5) * step * 0.6;
      const jz = (k.rand() - 0.5) * step * 0.6;
      if (i++ % 3 === 2) k.b.box(0.26, 0.14, 0.26, '#5AAE4E', x + fx + jx, 0, z + fz + jz);
      else k.b.box(0.06, 0.2, 0.06, '#3E9B48', x + fx + jx, 0, z + fz + jz).box(0.18, 0.1, 0.18, colors[i % colors.length]!, x + fx + jx, 0.2, z + fz + jz);
    }
  }
}

/** Poste de madera con farolito cálido; se enciende con el avance de la esfera, como los faroles del kit. */
export function lanternPost(k: Kit, x: number, z: number) {
  k.b.box(0.18, 1.3, 0.18, '#7A4E2D', x, 0, z).box(0.26, 0.06, 0.26, '#5B3A22', x, 1.3, z);
  k.b.box(0.34, 0.06, 0.34, '#4A3020', x, 1.72, z).box(0.12, 0.08, 0.12, '#4A3020', x, 1.78, z);
  k.light(0.3, 0.36, 0.3, x, 1.36, z, k.autoLevel(), '#FFD27A', '#E8D9B8');
}

/** Carretilla de madera cargada de cosecha, con la rueda hacia +x. */
export function wheelbarrow(b: BlockBatch, x: number, z: number, crops: readonly string[]) {
  b.box(0.9, 0.32, 0.62, '#B98552', x, 0.22, z).box(0.1, 0.36, 0.36, '#3D3026', x + 0.5, 0, z);
  for (const s of [-1, 1]) b.box(0.08, 0.22, 0.08, '#6B4228', x - 0.3, 0, z + s * 0.22).box(0.62, 0.06, 0.06, '#8A5A34', x - 0.7, 0.44, z + s * 0.24);
  crops.forEach((c, i) => b.box(0.2, 0.18, 0.2, c, x - 0.25 + (i % 3) * 0.24, 0.5, z + (i < 3 ? -0.12 : 0.12)));
}
