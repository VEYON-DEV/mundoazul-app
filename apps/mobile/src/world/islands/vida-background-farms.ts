import type { BlockBatch } from '../blocks';
import { groundAt, PADS, padY, type Rand, road } from './vida-background-land';
import { chimney, door, frame, type Frame, gable, hip, pane, plinth } from './vida-background-parts';

/*
 * Caseríos de la ladera de enfrente, cada uno con su silueta: el cortijo en L
 * encalado con parra, el establo de piedra y madera con su corral y almiares,
 * la casona de dos pisos con balcón, el palomar, el molino de la balsa y, en
 * las lomas de atrás, una aldea con su ermita. Los une un camino de tierra.
 */

const LIME = '#F3EBDD';
const LIME2 = '#EFE2C8';
const STONE = '#D2BE98';
const TILE = '#C8643B';
const TILE2 = '#B9552F';
const TILE3 = '#D7784A';
const ROAD = '#E3CFA2';

export function farms(b: BlockBatch, lit: BlockBatch, rand: Rand) {
  cortijo(frame(b, lit, PADS.cortijo.x, padY(PADS.cortijo), PADS.cortijo.z - 0.4, 0.06));
  establo(frame(b, lit, PADS.establo.x + 0.6, padY(PADS.establo), PADS.establo.z - 0.6, -0.05), rand);
  casona(frame(b, lit, PADS.casona.x, padY(PADS.casona), PADS.casona.z - 0.3, -0.12));
  palomar(frame(b, lit, PADS.palomar.x, padY(PADS.palomar), PADS.palomar.z, 0.2));
  molino(frame(b, lit, PADS.balsa.x + 3.6, padY(PADS.balsa), PADS.balsa.z + 1.2, 0.3));
  // Caminos: el de la orilla de la bahía sube entre los caseríos hasta la balsa y cruza la loma.
  road(b, [[1.0, -41.0], [-3.2, -38.6], [-7.4, -35.6], [-13.6, -34.0], [-24.6, -33.6], [-25.4, -41.0], [-21.4, -47.4], [-10.6, -48.8], [-4.4, -50.6], [0.4, -56.6]], 1.25, ROAD);
  road(b, [[-13.6, -34.0], [-17.8, -31.6], [-18.4, -27.4], [-12.4, -26.4], [-6.6, -26.0], [-4.6, -23.8]], 1.05, ROAD);
  road(b, [[-46, -19.4], [-33, -21.6], [-24.4, -22.8], [-18.4, -27.4]], 0.95, '#D8C08E');
  hamlet(b, lit, rand);
}

/** Cortijo encalado en L: ala larga, ala que avanza hacia el frente, parra y patio con su tapia. */
function cortijo(f: Frame) {
  plinth(f, 6.0, 4.6, 1.2);
  f.box(5.4, 2.0, 2.6, LIME, 0, 0, -0.9).box(2.2, 1.7, 2.6, LIME2, 1.9, 0, 1.7);
  f.box(5.46, 0.26, 2.66, '#D9C7A3', 0, 0, -0.9).box(2.26, 0.26, 2.66, '#D9C7A3', 1.9, 0, 1.7);
  gable(f, 5.4, 2.6, 2.0, 0.5, TILE, LIME, true, 0.28, 0, -0.9, true);
  gable(f, 2.2, 2.6, 1.7, 0.5, TILE3, LIME2, false, 0.24, 1.9, 1.7);
  chimney(f, -1.6, -1.4, 2.4, 1.1);
  chimney(f, 2.3, 2.2, 2.1, 0.7, '#E2D3B6');
  door(f, 'z', -0.6, 0, 0.4, 0.7, 1.25);
  for (const a of [-2.1, 0.5]) pane(f, 'z', a, 1.0, 0.4, '#3E7F6A', a > 0);
  pane(f, 'z', 1.9, 0.9, 3.0, '#3E7F6A', true);
  pane(f, 'x', 1.6, 0.9, 3.0, '#3E7F6A');
  pane(f, 'x', -1.0, 1.1, 2.7, '#3E7F6A');
  // Parra sobre el patio: postes, vigas y un techo de hojas.
  for (const [x, z] of [[-2.4, 0.5], [0.6, 0.5], [-2.4, 2.4], [0.6, 2.4]] as const) f.box(0.12, 1.5, 0.12, '#8B5A3C', x, 0, z);
  f.box(3.4, 0.1, 0.16, '#8B5A3C', -0.9, 1.5, 0.5).box(3.4, 0.1, 0.16, '#8B5A3C', -0.9, 1.5, 2.4);
  f.box(3.3, 0.16, 2.2, '#5DA24C', -0.9, 1.6, 1.45).box(1.2, 0.14, 0.9, '#6DB257', -1.6, 1.74, 1.2).box(0.18, 0.14, 0.18, '#7A3F7E', -0.4, 1.44, 2.3);
  // Tapia baja del patio, con portón, y un horno de pan encalado.
  f.box(3.2, 0.5, 0.18, LIME2, -1.2, 0, 3.1).box(0.18, 0.5, 2.4, LIME2, -2.8, 0, 1.9);
  f.box(0.9, 0.6, 0.9, LIME, -3.5, 0, 0.9).box(0.6, 0.3, 0.6, LIME, -3.5, 0.6, 0.9).box(0.3, 0.3, 0.06, '#5A4A3E', -3.5, 0.15, 1.36);
  for (const [x, c] of [[-1.4, '#E5484D'], [-0.4, '#F28AB0'], [0.2, '#FCD34D']] as const) f.box(0.26, 0.24, 0.26, '#C0714A', x, 0.5, 3.12).box(0.28, 0.16, 0.28, c, x, 0.74, 3.12);
}

/** Establo: zócalo de piedra, tablas de madera arriba, pajar, cobertizo, corral con animales y almiares. */
function establo(f: Frame, rand: Rand) {
  plinth(f, 7.6, 4.4, 1.4);
  f.box(6.0, 1.3, 2.8, '#BCA684', 0, 0, -0.8).box(6.0, 1.0, 2.8, '#9C6B45', 0, 1.3, -0.8);
  for (let x = -2.7; x <= 2.7; x += 0.6) f.box(0.08, 0.96, 0.05, '#7E5235', x, 1.32, 0.62);
  gable(f, 6.0, 2.8, 2.3, 0.55, '#9E4A2C', '#9C6B45', true, 0.3, 0, -0.8, true);
  // Portón doble con su cruz, puerta del pajar y ventanuco.
  f.box(1.4, 1.7, 0.08, '#6B4A2E', -0.6, 0, 0.62).box(1.5, 0.1, 0.12, '#D6C6A6', -0.6, 1.7, 0.64);
  f.tilt(0.1, 1.9, 0.05, '#C49A62', -0.6, 0.85, 0.68, 0, 0.7).tilt(0.1, 1.9, 0.05, '#C49A62', -0.6, 0.85, 0.68, 0, -0.7);
  f.box(0.7, 0.6, 0.06, '#3A2E26', 1.9, 1.5, 0.62).box(0.9, 0.08, 0.3, '#B98552', 1.9, 1.42, 0.7);
  f.box(0.06, 0.6, 0.7, '#3A2E26', 3.02, 2.3, -0.8);
  pane(f, 'z', 1.9, 0.5, 0.6, '', false, 0.4);
  // Cobertizo de una sola agua contra el costado izquierdo, con leña apilada.
  f.box(1.8, 1.3, 2.4, '#BCA684', -3.9, 0, -0.9).tilt(2.3, 0.14, 2.9, '#8B5A3C', -3.9, 1.48, -0.9, 0, 0.32);
  for (let i = 0; i < 4; i++) f.box(1.4, 0.18, 0.4, i % 2 ? '#A0734A' : '#8B6240', -3.9, i * 0.18, 0.5);
  // Corral de palos delante, con ovejas y una vaca.
  const fence = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.9));
    for (let i = 0; i <= n; i++) f.box(0.1, 0.62, 0.1, '#8B5A3C', x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n);
    const along = x0 === x1;
    for (const y of [0.24, 0.5]) f.box(along ? 0.06 : Math.abs(x1 - x0), 0.06, along ? Math.abs(z1 - z0) : 0.06, '#A97B52', (x0 + x1) / 2, y, (z0 + z1) / 2);
  };
  fence(-3.2, 1.0, -3.2, 3.2);
  fence(-3.2, 3.2, 2.6, 3.2);
  fence(2.6, 1.0, 2.6, 3.2);
  for (let i = 0; i < 4; i++) sheep(f, -2.4 + i * 1.2 + rand() * 0.4, 1.4 + rand() * 1.4);
  f.box(0.5, 0.42, 1.0, '#F2EFEA', 1.6, 0.32, 2.2).box(0.24, 0.2, 0.36, '#3E3A36', 1.6, 0.6, 2.84).box(0.2, 0.18, 0.24, '#3E3A36', 1.62, 0.5, 1.95);
  for (const [x, z] of [[1.42, 1.8], [1.78, 1.8], [1.42, 2.6], [1.78, 2.6]] as const) f.box(0.1, 0.32, 0.1, '#5A4A3E', x, 0, z);
  // Almiares de paja y pacas redondas junto al establo.
  for (const [x, z, s] of [[3.3, 0.6, 1], [3.4, 2.2, 0.8]] as const) {
    f.box(1.2 * s, 0.7 * s, 1.2 * s, '#E2C56A', x, 0, z).box(0.86 * s, 0.5 * s, 0.86 * s, '#D9B85A', x, 0.7 * s, z).box(0.44 * s, 0.34 * s, 0.44 * s, '#E2C56A', x, 1.2 * s, z).box(0.06, 0.4, 0.06, '#7A5A3E', x, 1.5 * s, z);
  }
  for (const x of [-0.4, 0.4]) f.box(0.7, 0.62, 0.62, '#D9B85A', x + 3.0, 0, -2.6).box(0.5, 0.64, 0.44, '#E7CF7E', x + 3.0, 0, -2.6);
}

function sheep(f: Frame, x: number, z: number) {
  f.box(0.5, 0.3, 0.32, '#F4F1EA', x, 0.2, z).box(0.16, 0.16, 0.16, '#3E3A36', x + 0.3, 0.36, z);
}

/** Casona de piedra de dos pisos: esquinas talladas, balcón de madera y tejado a cuatro aguas. */
function casona(f: Frame) {
  plinth(f, 4.0, 3.4, 1.4);
  f.box(3.6, 3.3, 2.8, STONE, 0, 0, 0);
  for (const s of [-1, 1]) for (let r = 0; r < 6; r++) f.box(0.3, 0.5, 0.3, r % 2 ? '#C4A97F' : '#E2CFA8', s * 1.68, r * 0.55, 1.28);
  f.box(3.7, 0.14, 2.9, '#E2CFA8', 0, 1.55, 0).box(3.7, 0.16, 2.9, '#E2CFA8', 0, 3.2, 0);
  hip(f, 3.6, 2.8, 3.3, 0.5, TILE2, 0.3);
  chimney(f, 1.1, -0.6, 3.6, 1.0, '#D9C6A0');
  door(f, 'z', 0, 0, 1.4, 0.7, 1.2, '#6B4A2E');
  for (const a of [-1.05, 1.05]) pane(f, 'z', a, 0.7, 1.4, '#3E6E8C');
  // Balcón corrido del primer piso, con barandilla y macetas.
  f.box(2.6, 0.1, 0.6, '#8B5A3C', 0, 1.9, 1.7).box(2.6, 0.08, 0.06, '#7A4E2D', 0, 2.52, 1.98);
  for (let x = -1.25; x <= 1.26; x += 0.31) f.box(0.05, 0.56, 0.05, '#7A4E2D', x, 2.0, 1.98);
  door(f, 'z', -0.5, 2.0, 1.4, 0.56, 1.0, '#5A3E2A');
  pane(f, 'z', 0.55, 2.3, 1.4, '#3E6E8C', true);
  pane(f, 'z', 1.35, 2.3, 1.4, '#3E6E8C');
  for (const [x, c] of [[-1.1, '#E5484D'], [0.0, '#F28AB0'], [1.0, '#FCD34D']] as const) f.box(0.2, 0.18, 0.2, c, x, 2.0, 1.86);
  pane(f, 'x', 0.3, 0.7, 1.8, '#3E6E8C');
  pane(f, 'x', 0.3, 2.3, 1.8, '#3E6E8C', true);
  // Pérgola lateral con una mesa.
  f.box(0.1, 1.4, 0.1, '#8B5A3C', 2.6, 0, 1.2).box(0.1, 1.4, 0.1, '#8B5A3C', 2.6, 0, -0.6).box(1.0, 0.12, 2.0, '#5DA24C', 2.2, 1.4, 0.3);
}

/** Palomar encalado: torre cuadrada con agujeros en hileras, cornisa y tejado en pirámide. */
function palomar(f: Frame) {
  plinth(f, 1.9, 1.9, 1.2);
  f.box(1.8, 3.0, 1.8, LIME, 0, 0, 0).box(1.96, 0.14, 1.96, '#D9C7A3', 0, 2.3, 0);
  for (const y of [1.6, 2.0, 2.55]) {
    for (const a of [-0.5, 0, 0.5]) f.box(0.16, 0.16, 0.05, '#4A3E36', a, y, 0.92).box(0.05, 0.16, 0.16, '#4A3E36', 0.92, y, a);
  }
  door(f, 'z', 0, 0, 0.9, 0.5, 0.9, '#6B4A2E');
  hip(f, 1.8, 1.8, 3.0, 0.62, TILE3, 0.2);
  f.box(0.12, 0.4, 0.12, '#F3EBDD', 0, 3.8, 0);
}

/** Molino de agua de la balsa: torre de celosía, rueda de aspas, cola y su depósito. */
function molino(f: Frame) {
  const legs = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const;
  for (const [x, z] of legs) f.box(0.08, 4.2, 0.08, '#8E9AA6', x * (1 - 0.2), 0, z * (1 - 0.2));
  for (const y of [1.2, 2.4, 3.6]) {
    const k = 1 - (y / 4.2) * 0.3;
    f.box(0.9 * k, 0.06, 0.06, '#8E9AA6', 0, y, 0.4 * k).box(0.06, 0.06, 0.9 * k, '#8E9AA6', 0.4 * k, y, 0);
  }
  for (const s of [-1, 1]) f.tilt(0.05, 1.5, 0.05, '#8E9AA6', 0, 0.75 + 1.2, 0.42, 0, s * 0.62);
  f.box(0.3, 0.3, 0.5, '#6E7C88', 0, 4.15, 0);
  for (let i = 0; i < 12; i++) f.tilt(0.18, 0.95, 0.04, i % 2 ? '#E9EEF2' : '#C9D3DB', 0, 4.3, 0.32, 0, (i / 12) * Math.PI * 2);
  f.box(0.06, 0.06, 1.2, '#6E7C88', 0, 4.28, -0.6).box(0.05, 0.6, 0.5, '#C8643B', 0, 4.0, -1.2);
  // Depósito redondo (caja con aros) y el caño que llena la balsa.
  f.box(1.4, 0.9, 1.4, '#B8C2C8', -1.4, 0, 0.8).box(1.2, 0.9, 1.6, '#B8C2C8', -1.4, 0, 0.8).box(1.6, 0.08, 1.2, '#8E9AA6', -1.4, 0.46, 0.8);
  f.box(0.14, 0.14, 1.4, '#7E8A94', -1.4, 0.7, 2.1);
}

/** Aldea de las lomas de atrás: casas en racimo, una ermita con espadaña y un cortijo grande. */
function hamlet(b: BlockBatch, lit: BlockBatch, rand: Rand) {
  const spots: readonly [number, number, number, number, number][] = [
    [-15.6, -66.4, 2.6, 2.0, 0.1], [-12.4, -67.8, 2.2, 1.8, -0.2], [-18.6, -69.2, 2.4, 2.0, 0.25], [-14.0, -71.0, 2.0, 1.8, 0], [10.6, -64.6, 3.4, 2.2, 0.15], [13.6, -66.8, 1.8, 1.6, -0.1],
  ];
  for (const [x, z, w, d, r] of spots) {
    const y = groundAt(x, z);
    if (y === null) continue;
    const f = frame(b, lit, x, y, z, r);
    const h = 1.5 + rand() * 0.9;
    plinth(f, w, d, 1.2);
    f.box(w, h, d, rand() < 0.6 ? LIME : STONE, 0, 0, 0);
    gable(f, w, d, h, 0.5, [TILE, TILE2, TILE3][Math.floor(rand() * 3)]!, LIME, w >= d, 0.24);
    pane(f, 'z', -w * 0.22, h * 0.45, d / 2, '', rand() < 0.5, 0.42);
    pane(f, 'z', w * 0.24, h * 0.45, d / 2, '', false, 0.42);
  }
  const ey = groundAt(-2.6, -76.4);
  if (ey !== null) ermita(frame(b, lit, -2.6, ey, -76.4, -0.15));
}

/** Ermita en la loma: nave encalada con fachada al frente, espadaña con campana y atrio. */
function ermita(f: Frame) {
  plinth(f, 2.8, 4.2, 1.4);
  f.box(2.4, 2.2, 4.0, LIME, 0, 0, 0);
  gable(f, 2.4, 4.0, 2.2, 0.55, TILE2, LIME, false, 0.22);
  // Espadaña sobre la fachada: muro con dos huecos para campanas y su remate.
  f.box(1.4, 1.6, 0.36, LIME, 0, 2.7, 1.86).box(0.9, 0.5, 0.36, LIME, 0, 4.3, 1.86).box(0.3, 0.3, 0.3, LIME, 0, 4.8, 1.86);
  for (const a of [-0.32, 0.32]) f.box(0.34, 0.56, 0.4, '#3A3430', a, 3.3, 1.86).box(0.2, 0.22, 0.2, '#C9A23A', a, 3.36, 1.86);
  door(f, 'z', 0, 0, 2.0, 0.7, 1.3, '#6B4A2E');
  f.box(0.3, 0.3, 0.06, '#3A4656', 0, 1.6, 2.02);
  f.box(3.0, 0.2, 1.2, '#D8C49A', 0, 0, 2.6);
}
