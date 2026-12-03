import * as THREE from 'three';
import { BlockBatch } from '../blocks';
import { C, type Kit } from '../kit';
import { vidaBackground } from './vida-background';
import { cypress, pot, raisedBed, sunflower, veg } from './vida-huerta';

/*
 * Fondo del Jardín de la Vida: la huerta sube en tres terrazas de piedra hacia
 * la esquina del fondo, con la casa de campo y el invernadero arriba. Es lo que
 * da profundidad detrás de las dos estaciones (la cámara mira hacia allá).
 */

const WEST = -14.8;
/** Cada terraza: altura de su piso, su franja en z y hasta dónde llega hacia el este. */
const TIERS = [
  { y: 0.5, back: -7.4, front: -4.0, east: 3.0 },
  { y: 1.1, back: -10.8, front: -7.4, east: 1.4 },
  { y: 1.7, back: -14.8, front: -10.8, east: -0.2 },
] as const;
/** La escalera central que sube hasta la casa. */
const STAIR_X = -5.8;
const STONES = ['#D8C29A', '#CDB48A', '#E2CFA8', '#C4A97F'];

/** Vidrio del invernadero: una sola malla translúcida con colores por vértice. */
const GLASS = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false });
GLASS.userData.shared = true;

export function terraces(k: Kit) {
  const { b } = k;
  TIERS.forEach((t, i) => {
    const below = i ? TIERS[i - 1]!.y : 0;
    const cx = (t.east + WEST) / 2;
    const cz = (t.front + t.back) / 2;
    b.box(t.east - WEST, t.y - 0.06, t.front - t.back, '#BFA57C', cx, 0, cz).box(t.east - WEST, 0.06, t.front - t.back, '#7CC66A', cx, t.y - 0.06, cz);
    stoneFace(k, 'x', WEST, t.east, t.front, below, t.y);
    stoneFace(k, 'z', t.back, t.front, t.east, 0, t.y);
    // Plantas que cuelgan del borde de cada terraza.
    const drop = Math.min(0.5, t.y - below);
    for (let x = WEST + 0.8; x < t.east - 0.4; x += 1.7 + k.rand()) {
      if (Math.abs(x - STAIR_X) < 1.1) continue;
      b.box(0.36, drop, 0.1, '#4E9F45', x, t.y - drop, t.front + 0.1);
      if (k.rand() < 0.5) b.box(0.14, 0.12, 0.08, k.pick(['#F28AB0', '#FCD34D', C.white]), x + 0.08, t.y - 0.2, t.front + 0.16);
    }
    stairs(k, t.front, below, t.y);
  });

  // Loma al oeste, detrás de la fuente: cierra el fondo con olivo y cipreses.
  b.box(1.9, 0.44, 5.0, '#BFA57C', -13.85, 0, -1.5).box(1.9, 0.06, 5.0, '#7CC66A', -13.85, 0.44, -1.5);
  stoneFace(k, 'x', WEST, -12.9, 1.0, 0, 0.5);
  stoneFace(k, 'z', -4.0, 1.0, -12.9, 0, 0.5);
  k.tree(-13.5, -1.6, 2.8, '#7FA36B', '#A3BE8C');

  // Primera terraza: camas largas y quien cosecha con su sombrero de paja.
  raisedBed(b, -10.4, 0.5, -4.9, 6.4, ['lechuga', 'col']);
  raisedBed(b, -10.4, 0.5, -6.6, 6.4, ['zanahoria', 'lechuga']);
  raisedBed(b, -1.2, 0.5, -4.9, 6.4, ['tomate', 'pimiento']);
  raisedBed(b, -1.2, 0.5, -6.8, 6.4, ['col', 'zanahoria']);
  k.npc(-2.2, -5.85, 0, 'garden', true, { hat: 'sombrero-paja', top: 'camisa', topColor: '#F3E7D3', bottom: 'jean' }).root.position.y = 0.5;
  harvestBasket(b, -0.8, 0.5, -5.9, '#E5484D');
  harvestBasket(b, -3.6, 0.5, -5.9, '#F28C28');

  // Segunda terraza: frutales y olivo a la izquierda, maíz y tomates a la derecha.
  for (const [x, fruit] of [[-13.0, '#F59E0B'], [-10.6, '#E5484D'], [-8.4, '#FCD34D']] as const) k.tree(x, -9.2, 2.9, '#2E9E5B', '#4CBF6A', fruit);
  k.tree(-7.0, -9.8, 2.7, '#7FA36B', '#A3BE8C');
  raisedBed(b, -1.6, 1.1, -8.2, 5.6, ['maiz', 'tomate'], 0.6);
  for (let x = -4.0; x <= 0.6; x += 0.9) sunflower(b, x, 1.1, -10.3, 1.4 + k.rand() * 0.3);
  k.npc(-2.4, -9.3, 0.3, 'garden', false, { hat: 'gorra', top: 'polo', topColor: '#3F8C8A' }).root.position.y = 1.1;

  // Arriba: la casa de campo, el invernadero y una hilera de cipreses al borde.
  farmhouse(k, -9.7, 1.7, -12.9);
  greenhouse(k, -2.7, 1.7, -12.9);
  b.box(1.3, 0.05, 2.0, '#E2CFA8', STAIR_X, 1.7, -11.8).box(3.4, 0.05, 1.0, '#E2CFA8', -8.0, 1.7, -11.1);
  for (const [x, y, z, h] of [
    [-14.2, 1.7, -14.0, 4.2], [-14.2, 1.7, -11.6, 3.8], [-14.2, 1.1, -8.4, 4.0], [-14.2, 0.5, -5.4, 3.6], [-14.3, 0.5, -3.2, 4.2], [-14.3, 0.5, 0.2, 3.6],
    [-0.9, 1.7, -14.3, 3.6], [0.8, 1.1, -10.4, 3.4], [-12.6, 1.7, -14.4, 3.2],
  ] as const) cypress(k, x, y, z, h);

  // Más allá del canal: el paisaje del fondo (mallas y azar propios; no toca lo de arriba).
  vidaBackground(k);
}

/** Cara de piedra de un muro que mira a +z o +x (hacia la cámara): hileras de bloques que sobresalen un poco y su remate. */
function stoneFace(k: Kit, along: 'x' | 'z', a0: number, a1: number, at: number, y0: number, y1: number) {
  const rows = Math.max(1, Math.round((y1 - y0) / 0.28));
  const h = (y1 - y0) / rows;
  for (let r = 0; r < rows; r++) {
    let a = a0 + (r % 2) * 0.35;
    while (a < a1 - 0.1) {
      const w = Math.min(0.55 + k.rand() * 0.4, a1 - a);
      const mid = a + w / 2;
      const c = k.pick(STONES);
      if (along === 'x') k.b.box(w - 0.05, h - 0.04, 0.12, c, mid, y0 + r * h, at + 0.04);
      else k.b.box(0.12, h - 0.04, w - 0.05, c, at + 0.04, y0 + r * h, mid);
      a += w;
    }
  }
  const len = a1 - a0;
  if (along === 'x') k.b.box(len, 0.1, 0.34, '#EADBB8', (a0 + a1) / 2, y1 - 0.04, at);
  else k.b.box(0.34, 0.1, len, '#EADBB8', at, y1 - 0.04, (a0 + a1) / 2);
}

/** Escalera de piedra que baja desde el borde de una terraza, con sus muretes y postes de baranda. */
function stairs(k: Kit, front: number, y0: number, y1: number) {
  const n = Math.max(2, Math.ceil((y1 - y0) / 0.18));
  const h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const z = front + (n - i - 0.5) * 0.34;
    k.b.box(1.3, y0 + h * (i + 1) - 0.01, 0.34, i % 2 ? '#E6D6B4' : '#DCC9A3', STAIR_X, 0, z);
  }
  for (const sx of [-0.75, 0.75]) {
    k.b.box(0.18, y1 + 0.2 - y0, n * 0.34 + 0.1, '#C4A97F', STAIR_X + sx, y0, front + (n * 0.34) / 2);
    k.b.box(0.08, 0.6, 0.08, '#7A4E2D', STAIR_X + sx, y0 + 0.2, front + n * 0.34 - 0.1).box(0.08, 0.6, 0.08, '#7A4E2D', STAIR_X + sx, y1 + 0.2, front + 0.1);
  }
}

/** Canasta llena de lo recién cosechado. */
function harvestBasket(b: BlockBatch, x: number, y: number, z: number, crop: string) {
  b.box(0.6, 0.3, 0.42, '#C79A5B', x, y, z).box(0.64, 0.05, 0.46, '#A97B42', x, y + 0.3, z);
  for (const [dx, dz] of [[-0.15, -0.08], [0.12, 0.06], [0.0, -0.02], [0.18, -0.1]] as const) b.box(0.14, 0.14, 0.14, crop, x + dx, y + 0.28, z + dz);
}

/** Casa de campo con techo de tejas, chimenea y ventanas encendidas; mira al frente (+z). */
function farmhouse(k: Kit, x: number, y: number, z: number) {
  const { b } = k;
  const w = 5.4;
  const d = 2.8;
  const front = z + d / 2;
  b.box(w + 0.3, 0.3, d + 0.3, '#B9A27E', x, y, z).box(w, 2.3, d, '#F4E6C8', x, y + 0.3, z);
  // Esquinas de piedra y zócalo más oscuro: la casa se asienta en el piso.
  for (const sx of [-1, 1]) for (let r = 0; r < 4; r++) b.box(0.3, 0.42, 0.3, r % 2 ? '#D8C29A' : '#C4A97F', x + sx * (w / 2 - 0.12), y + 0.34 + r * 0.55, front - 0.12);
  b.box(w + 0.04, 0.22, d + 0.04, '#D9C7A3', x, y + 0.3, z);
  // Techo escalonado de tejas.
  const roof: [number, number, string][] = [[w + 0.6, d + 0.7, '#C8643B'], [w - 0.1, d - 0.1, '#D9774A'], [w - 0.9, d - 0.9, '#C8643B'], [w - 1.8, 0.5, '#B4532F']];
  roof.forEach(([rw, rd, c], i) => b.box(rw, 0.28, rd, c, x, y + 2.6 + i * 0.28, z));
  for (let tx = x - w / 2; tx <= x + w / 2; tx += 0.45) b.box(0.22, 0.1, 0.16, '#A9482A', tx, y + 2.62, front + 0.32);
  b.box(0.6, 1.5, 0.6, '#D8C29A', x + 1.7, y + 2.6, z - 0.5).box(0.74, 0.14, 0.74, '#B9A27E', x + 1.7, y + 4.1, z - 0.5);
  // Puerta con alero, ventanas cálidas con postigos y jardineras con flores.
  b.box(0.9, 1.5, 0.08, '#7A4E2D', x - 1.1, y + 0.3, front + 0.02).box(1.3, 0.1, 0.6, '#C8643B', x - 1.1, y + 1.95, front + 0.3);
  for (const wx of [x - 2.1, x + 0.3, x + 1.6]) litWindow(k, wx, y + 0.95, front, 'z');
  litWindow(k, z, y + 0.95, x + w / 2, 'x');
  for (const [px, s, bloom] of [[x - 1.9, 0.9, '#E5484D'], [x - 0.3, 1.0, '#F28AB0'], [x + 2.4, 0.8, '#FCD34D']] as const) pot(b, px, y + 0.3, front + 0.45, s, bloom);
  // Rosal trepador junto a la puerta.
  for (let i = 0; i < 5; i++) b.box(0.22, 0.32, 0.1, i % 2 ? '#4E9F45' : '#5DB352', x - 0.45, y + 0.4 + i * 0.32, front + 0.06).box(0.12, 0.1, 0.06, '#F28AB0', x - 0.4, y + 0.55 + i * 0.32, front + 0.12);
}

/** Ventana encendida con postigos y jardinera. `a` va a lo largo de la cara; `at` es la cara (+z o +x) de la casa. */
function litWindow(k: Kit, a: number, y: number, at: number, face: 'z' | 'x') {
  const box = (da: number, dy: number, w: number, h: number, out: number, c: string) =>
    face === 'z' ? k.b.box(w, h, 0.08, c, a + da, y + dy, at + out) : k.b.box(0.08, h, w, c, at + out, y + dy, a + da);
  if (face === 'z') k.light(0.64, 0.7, 0.06, a, y, at + 0.05, 0, '#FFD79A', C.glass);
  else k.light(0.06, 0.7, 0.64, at + 0.05, y, a, 0, '#FFD79A', C.glass);
  for (const s of [-1, 1]) box(s * 0.46, -0.04, 0.26, 0.78, 0.04, '#3E8C8A');
  box(0, -0.18, 0.84, 0.14, 0.08, '#8B5A3C');
  for (const fx of [-0.24, 0, 0.24]) box(fx, -0.06, 0.14, 0.12, 0.1, fx ? '#E5484D' : '#FCD34D');
}

/** Invernadero de vidrio con marcos blancos, mesas con almácigos y tomateras adentro. */
function greenhouse(k: Kit, x: number, y: number, z: number) {
  const { b } = k;
  const w = 3.8;
  const d = 2.8;
  const wall = 1.7;
  b.box(w + 0.2, 0.24, d + 0.2, '#C9B48E', x, y, z).box(w - 0.1, 0.03, d - 0.1, '#D9C9A6', x, y + 0.24, z);
  const top = y + 0.24 + wall;
  for (let fx = -w / 2; fx <= w / 2 + 0.01; fx += w / 4) {
    for (const sz of [-1, 1]) b.box(0.08, wall, 0.08, C.white, x + fx, y + 0.24, z + (sz * d) / 2);
  }
  for (const sx of [-1, 1]) b.box(0.08, wall, 0.08, C.white, x + (sx * w) / 2, y + 0.24, z);
  b.box(w + 0.1, 0.08, 0.1, C.white, x, top, z + d / 2).box(w + 0.1, 0.08, 0.1, C.white, x, top, z - d / 2).box(w + 0.1, 0.1, 0.1, C.white, x, top + 0.95, z);
  // Techo a dos aguas: largueros inclinados y el vidrio en una sola malla aparte.
  const slope = Math.atan2(0.95, d / 2);
  const span = Math.hypot(0.95, d / 2);
  for (let fx = -w / 2; fx <= w / 2 + 0.01; fx += w / 4) {
    for (const sz of [-1, 1]) b.boxC(0.07, 0.07, span, C.white, x + fx, top + 0.5, z + (sz * d) / 4, sz * slope);
  }
  const glass = new BlockBatch({ jitter: 0.04, seed: 61 });
  glass.box(w, wall, 0.03, '#DDF4FF', x, y + 0.24, z + d / 2).box(w, wall, 0.03, '#DDF4FF', x, y + 0.24, z - d / 2);
  glass.box(0.03, wall, d, '#DDF4FF', x + w / 2, y + 0.24, z).box(0.03, wall, d, '#DDF4FF', x - w / 2, y + 0.24, z);
  for (const sz of [-1, 1]) glass.boxC(w, 0.03, span, '#E8FAFF', x, top + 0.48, z + (sz * d) / 4, sz * slope);
  k.add(glass.build({ castShadow: false, receiveShadow: false, material: GLASS }));
  // Adentro: mesas con almácigos, macetas y dos tomateras que llegan al techo.
  for (const sz of [-1, 1]) {
    const tz = z + sz * 0.8;
    b.box(w - 0.6, 0.08, 0.6, '#B98552', x, y + 0.84, tz).box(0.08, 0.6, 0.08, '#8B5A3C', x - w / 2 + 0.4, y + 0.24, tz).box(0.08, 0.6, 0.08, '#8B5A3C', x + w / 2 - 0.4, y + 0.24, tz);
    for (let px = x - w / 2 + 0.6; px < x + w / 2 - 0.4; px += 0.42) veg(b, sz < 0 ? 'albahaca' : 'lechuga', px, y + 0.92, tz);
  }
  for (const px of [x - 1.2, x + 1.2]) veg(b, 'tomate', px, y + 0.24, z);
  pot(b, x + 1.6, y + 0.24, z + d / 2 + 0.5, 0.9, '#FCD34D');
}
