import type { BlockBatch } from '../blocks';
import { groundAt, PADS, padY, type Rand, road } from './vida-background-land';
import { chimney, door, frame, type Frame, gable, hip, pane, plinth } from './vida-background-parts';

/*
 * El pueblo de la bahía, detrás de la casa de campo: casas encaladas que suben
 * la loma en tres calles, cada una distinta (de un piso, de dos con balcón, de
 * azotea con parra, torre), la iglesia con su campanario, el muelle con botes
 * y veleros fondeados en la bahía.
 */

type Kind = 'casa' | 'alta' | 'azotea' | 'torre';
/** [x, z, giro, ancho, fondo, tipo] en coordenadas del fondo. */
type Lot = readonly [number, number, number, number, number, Kind];

const LOTS: readonly Lot[] = [
  // Calle de abajo, junto al agua.
  [-2.2, -40.2, 0.1, 2.4, 2.0, 'casa'], [0.6, -40.8, -0.05, 2.0, 2.2, 'alta'], [10.2, -40.4, 0.05, 2.6, 2.0, 'azotea'], [13.0, -40.0, -0.1, 2.0, 1.9, 'casa'], [15.6, -39.2, -0.2, 2.2, 2.0, 'alta'],
  // Calle del medio.
  [-0.8, -44.6, 0.0, 2.2, 2.0, 'azotea'], [9.8, -44.6, 0.1, 2.0, 2.2, 'torre'], [12.4, -45.0, -0.05, 2.6, 2.0, 'alta'], [15.4, -44.2, -0.15, 2.0, 1.8, 'casa'], [18.0, -43.0, -0.3, 2.2, 2.0, 'azotea'],
  // Calle de arriba, detrás de la iglesia.
  [-1.6, -49.4, 0.05, 2.4, 2.0, 'alta'], [1.4, -50.4, 0.0, 2.0, 1.8, 'casa'], [4.4, -51.2, -0.05, 2.6, 2.0, 'azotea'], [7.6, -50.8, 0.1, 2.2, 2.0, 'casa'], [10.8, -49.4, -0.05, 2.4, 2.0, 'alta'], [13.8, -48.8, -0.1, 2.0, 2.0, 'torre'], [16.8, -47.8, -0.25, 2.4, 1.9, 'casa'],
  // Cortijos sueltos en el cabo de la derecha.
  [24.6, -37.6, -0.3, 3.0, 2.2, 'casa'], [27.4, -41.6, -0.2, 2.2, 2.0, 'alta'], [21.6, -45.2, -0.35, 2.0, 1.8, 'azotea'],
];

const WALLS = ['#F3EBDD', '#EFE2C8', '#F5EEDF', '#EBDCC0', '#F2E4CF', '#E9D7B7'];
const TILES = ['#C8643B', '#B9552F', '#D7784A', '#C25A34'];
const SHUTTERS = ['#3E8C8A', '#3E6E8C', '#5C8A4A', '#8C4A3E', '#3E7F6A'];

export function village(b: BlockBatch, lit: BlockBatch, rand: Rand) {
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  for (const [x, z, r, w, d, kind] of LOTS) {
    const y = groundAt(x, z);
    if (y === null) continue;
    const f = frame(b, lit, x, y, z, r);
    house(f, rand, w, d, kind, pick(WALLS), pick(TILES), pick(SHUTTERS));
  }
  church(frame(b, lit, PADS.iglesia.x, padY(PADS.iglesia), PADS.iglesia.z, 0));
  // Calles: la de la orilla y una cuesta que sube junto a la iglesia.
  road(b, [[-3.6, -42.4], [1.6, -42.2], [8.6, -42.4], [17.4, -41.4], [22.4, -39.4]], 1.1, '#E6D8B4');
  road(b, [[8.8, -42.4], [9.0, -47.0], [6.0, -48.6], [0.2, -47.4]], 0.9, '#E6D8B4');
  harbor(b, lit, rand);
}

function house(f: Frame, rand: Rand, w: number, d: number, kind: Kind, wall: string, tile: string, shutter: string) {
  const h = kind === 'casa' ? 1.6 + rand() * 0.4 : kind === 'torre' ? 3.6 : kind === 'alta' ? 2.9 : 2.2;
  const half = d / 2;
  plinth(f, w, d, 1.6);
  f.box(w, h, d, wall, 0, 0, 0).box(w + 0.04, 0.28, d + 0.04, '#D9C7A3', 0, 0, 0);
  door(f, 'z', -w * 0.25, 0, half, 0.5, 0.95, rand() < 0.5 ? '#7A4E2D' : '#3E6E8C');
  pane(f, 'z', w * 0.22, 0.75, half, shutter, rand() < 0.35, 0.46);
  pane(f, 'x', 0, 0.75, w / 2, shutter, false, 0.46);
  if (h > 2.6) {
    for (const a of [-w * 0.25, w * 0.22]) pane(f, 'z', a, 2.0, half, shutter, rand() < 0.3, 0.46);
  }
  if (kind === 'alta') {
    // Balcón de hierro con macetas.
    f.box(1.0, 0.08, 0.4, '#8B8B8B', -w * 0.25, 1.75, half + 0.2).box(1.0, 0.06, 0.04, '#4A4A4A', -w * 0.25, 2.2, half + 0.4);
    for (const dx of [-0.45, -0.15, 0.15, 0.45]) f.box(0.04, 0.42, 0.04, '#4A4A4A', -w * 0.25 + dx, 1.8, half + 0.4);
    f.box(0.18, 0.16, 0.16, '#E5484D', -w * 0.25 - 0.3, 1.83, half + 0.3).box(0.18, 0.16, 0.16, '#F28AB0', -w * 0.25 + 0.3, 1.83, half + 0.3);
  }
  if (kind === 'azotea') {
    // Azotea: pretil, parra con su emparrado y un tendedero.
    f.box(w, 0.3, 0.12, wall, 0, h, half - 0.06).box(w, 0.3, 0.12, wall, 0, h, -half + 0.06).box(0.12, 0.3, d, wall, w / 2 - 0.06, h, 0).box(0.12, 0.3, d, wall, -w / 2 + 0.06, h, 0);
    f.box(0.08, 0.9, 0.08, '#8B5A3C', -w / 2 + 0.3, h, half - 0.3).box(0.08, 0.9, 0.08, '#8B5A3C', -w / 2 + 0.3, h, -half + 0.3);
    f.box(w * 0.55, 0.12, d - 0.4, '#5DA24C', -w / 2 + w * 0.3, h + 0.9, 0);
    f.box(0.5, 0.4, 0.5, wall, w * 0.25, h, -0.2).box(0.62, 0.08, 0.62, tile, w * 0.25, h + 0.4, -0.2);
    return;
  }
  if (kind === 'torre') hip(f, w, d, h, 0.6, tile, 0.22);
  else gable(f, w, d, h, 0.48, tile, wall, rand() < 0.65, 0.24);
  if (rand() < 0.7) chimney(f, w * 0.28, -d * 0.2, h + 0.3, 0.7, wall);
}

/** Iglesia del pueblo: nave con la fachada al frente, rosetón, campanario con cúpula y la plaza. */
function church(f: Frame) {
  const wall = '#F5EEDF';
  plinth(f, 3.0, 5.0, 1.6);
  f.box(2.8, 2.8, 4.8, wall, 0, 0, -0.2);
  gable(f, 2.8, 4.8, 2.8, 0.5, '#C25A34', wall, false, 0.24, 0, -0.2);
  // Fachada: portada de piedra, puerta, rosetón y espadaña de remate.
  f.box(1.4, 1.9, 0.12, '#E2CFA8', 0, 0, 2.24).box(0.8, 1.4, 0.08, '#6B4A2E', 0, 0, 2.32);
  f.box(0.6, 0.6, 0.08, '#E2CFA8', 0, 2.1, 2.22).box(0.38, 0.38, 0.06, '#5A7FA8', 0, 2.21, 2.28);
  f.box(0.3, 0.5, 0.2, wall, 0, 3.4, 2.1).box(0.1, 0.4, 0.08, '#C9A23A', 0, 3.9, 2.1).box(0.3, 0.08, 0.08, '#C9A23A', 0, 4.08, 2.1);
  for (const z of [-1.4, 0.4]) pane(f, 'x', z, 1.3, 1.4, '', false, 0.7);
  // Campanario a la izquierda: fuste, cornisa, campanas en sus huecos, cúpula escalonada y veleta.
  const tx = -2.0;
  const tz = 1.2;
  f.box(1.4, 5.2, 1.4, wall, tx, 0, tz).box(1.56, 0.14, 1.56, '#E2CFA8', tx, 3.6, tz).box(1.56, 0.14, 1.56, '#E2CFA8', tx, 5.2, tz);
  for (const s of [-1, 1]) f.box(0.5, 0.9, 0.08, '#3A3430', tx, 4.1, tz + s * 0.7).box(0.08, 0.9, 0.5, '#3A3430', tx + s * 0.7, 4.1, tz);
  f.box(0.34, 0.34, 0.34, '#C9A23A', tx, 4.3, tz);
  f.box(1.2, 0.4, 1.2, '#C25A34', tx, 5.34, tz).box(0.86, 0.36, 0.86, '#D7784A', tx, 5.74, tz).box(0.46, 0.3, 0.46, '#C25A34', tx, 6.1, tz);
  f.box(0.08, 0.6, 0.08, '#4A4A4A', tx, 6.4, tz).box(0.36, 0.06, 0.06, '#4A4A4A', tx, 6.8, tz);
  pane(f, 'z', tx, 2.0, tz + 0.7, '', true, 0.5);
  // Plaza delante: losas, un banco y un árbol con alcorque.
  f.box(5.2, 0.06, 1.4, '#E6D8B4', -0.6, 0, 3.0);
  f.box(1.0, 0.2, 0.3, '#B98552', 1.6, 0.2, 3.2).box(0.12, 0.2, 0.12, '#7A4E2D', 1.2, 0, 3.2).box(0.12, 0.2, 0.12, '#7A4E2D', 2.0, 0, 3.2);
  f.box(0.6, 0.12, 0.6, '#CDB48A', 2.4, 0, 1.4).box(0.2, 0.9, 0.2, '#7A4E2D', 2.4, 0, 1.4).box(1.2, 0.8, 1.2, '#4FA84A', 2.4, 0.9, 1.4).box(0.7, 0.4, 0.7, '#5DB352', 2.4, 1.7, 1.4);
}

/** Muelle de tablas sobre pilotes, botes amarrados y veleros fondeados en la bahía. */
function harbor(b: BlockBatch, lit: BlockBatch, rand: Rand) {
  const sea = -3.15;
  const pier = frame(b, lit, 8.4, sea, -34.2, 0.08);
  pier.box(1.3, 0.14, 6.6, '#A97B52', 0, 0.42, 0);
  for (let z = -3.0; z <= 3.01; z += 1.5) pier.box(0.16, 0.6, 0.16, '#6B4A2E', -0.6, 0, z).box(0.16, 0.6, 0.16, '#6B4A2E', 0.6, 0, z);
  pier.box(0.24, 0.9, 0.24, '#6B4A2E', 0.6, 0, 3.2).box(0.3, 0.3, 0.3, '#FFD38A', 0.6, 0.9, 3.2).glow(0.2, 0.2, 0.2, '#FFE2A8', 0.6, 0.95, 3.2);
  for (const [x, z, r, c] of [[6.8, -33.4, 0.3, '#3E8CC8'], [10.0, -35.0, -0.2, '#E5484D']] as const) rowboat(frame(b, lit, x, sea, z, r), c);
  for (const [x, z, r] of [[3.4, -28.6, 0.4], [13.0, -25.2, -0.3], [0.6, -21.4, 0.9], [17.4, -21.6, 0.2]] as const) sailboat(frame(b, lit, x, sea, z, r), rand);
}

function rowboat(f: Frame, color: string) {
  f.box(1.3, 0.3, 0.5, color, 0, 0, 0).box(1.1, 0.06, 0.36, '#C79A5B', 0, 0.22, 0).box(0.3, 0.2, 0.4, color, 0.6, 0.12, 0);
}

function sailboat(f: Frame, rand: Rand) {
  const hull = rand() < 0.5 ? '#F5F5F0' : '#E9EEF2';
  f.box(1.8, 0.36, 0.62, hull, 0, -0.04, 0).box(1.4, 0.3, 0.5, hull, 0.15, -0.02, 0).box(0.5, 0.26, 0.4, hull, 1.0, 0.04, 0);
  f.box(1.84, 0.06, 0.64, rand() < 0.5 ? '#3E6E8C' : '#C8643B', 0, 0.2, 0).box(0.7, 0.18, 0.4, '#E2CFA8', -0.2, 0.32, 0);
  f.box(0.07, 2.4, 0.07, '#6B5A4A', 0.2, 0.32, 0);
  // Vela mayor y foque: escalones que dibujan los triángulos.
  for (let i = 0; i < 4; i++) f.box(1.0 - i * 0.22, 0.5, 0.04, '#FBF8F0', -0.32 + i * 0.11, 0.6 + i * 0.5, 0.06);
  for (let i = 0; i < 3; i++) f.box(0.6 - i * 0.18, 0.5, 0.04, '#F2E8D4', 0.55 - i * 0.09, 0.6 + i * 0.5, -0.04);
}
