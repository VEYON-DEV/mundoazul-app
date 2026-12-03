import type { BlockBatch } from '../blocks';
import { blockGroup, C, type IslandLayout, type Kit, place, type Pt, VIEW } from '../kit';
import { behindValley, valleBackdrop } from './movimiento-backdrop';
import { inRiver, type Rect, valleGround, valleRiver, WATER_Y, within } from './movimiento-terrain';

/*
 * Valle del Movimiento: un valle verde y soleado para moverse con calma. Del
 * portal baja un sendero de lajas hasta un cruce; de ahí se camina al puente
 * de piedra con su arco de rosas (Caminar), a la terraza de madera con
 * sillones firmes donde una vecina sube los brazos (Mover brazos) o a la banca
 * con cojines bajo un árbol (Descansar). Al fondo, la cascada, el pueblito y
 * los cerros cierran el valle.
 */

const PAVERS = ['#EED3A4', '#E6C592', '#F3DDB3', '#E0BC88'];
const TIMBER = '#B57D47';
const TIMBER_DARK = '#7A4C2A';
const PLANKS = ['#C08A52', '#B57D47', '#C99560'];
const CORAL = '#F07C5A';
const CREAM = '#F6EBD6';
const STONE = '#D8CDB8';
const STONE_DARK = '#B8AC98';
const LEAVES = ['#5DAE4A', '#4E9E45', '#6DBB55'];
const ROSES = ['#F28AB0', '#F07C5A', '#FFFFFF', '#F7B2C8'];
const LANTERN = '#FFD98A';

/** Cruce de veredas: final de la ruta de entrada y sitio de tu personaje sin estación elegida. */
const HUB: Pt = [5.4, 3.0];
/** Paseo del prado del oeste, donde caminan los vecinos. */
const LOOP: Pt[] = [[-4.6, 3.0], [-4.6, -5.2], [-11.8, -5.2], [-11.8, 9.8], [-4.6, 9.8]];
/** Tablero de la terraza (Mover brazos) y su altura. */
const DECK: Rect = [9.9, -7.1, 14.3, -2.5];
const DECK_Y = 0.12;
/** Puente sobre el río (Caminar): su tablero queda a ras del sendero. */
const BRIDGE: Rect = [-1.75, 1.7, 1.75, 4.3];
/** Viga del arco de rosas: sobre la cabeza más alta y sobre la marca que gira encima de tu personaje. */
const ARCH_Y = 3.3;
const ORB: Pt = [5.2, -3.6];
/** Banca con cojines (Descansar), mirando hacia la cámara. */
const REST: Pt = [3.0, 5.2];

/** Veredas: polilínea y ancho. Un solo punto es una placita redonda. */
const WALKS: readonly (readonly [readonly Pt[], number])[] = [
  [[[8.4, 12.8], [8.4, 8.4], [7.0, 5.6], HUB], 1.5],
  [[HUB], 2.6],
  [[HUB, [-4.6, 3.0]], 1.4],
  [[HUB, [9.0, -3.8], [9.8, -3.8]], 1.4],
  [[[7.0, 0.0], [5.2, -2.3]], 1.0],
  [[ORB], 3.2],
  [[[3.6, 3.0], [3.4, 4.6]], 1.1],
  [[[3.3, 5.4]], 2.0],
  [[...LOOP, LOOP[0]!], 1.2],
];

/** Prados con flores sueltas (lo que cae en veredas, río o terraza se salta). */
const MEADOWS: readonly Rect[] = [[-11.2, -4.6, -5.2, 9.2], [1.4, -8.6, 9.4, 1.8], [1.6, 4.0, 14.2, 14.2], [-3.6, 0.8, -1.3, 7.4], [-14.4, -1.4, -12.6, 14.2]];

/** Pictogramas de 5 columnas: caminar, mover los brazos y descansar. */
const WALK_ICON = ['..O..', '.OOO.', 'O.O.O', '..O..', '.O.O.', 'O...O'];
const ARMS_ICON = ['O.O.O', 'O.O.O', '.OOO.', '..O..', '.OOO.', '.O.O.'];
const REST_ICON = ['O....', 'O....', 'O....', 'OOOOO', 'O...O'];

/** Dirección horizontal hacia la cámara (para que letreros y bancas la miren). */
const VX = VIEW.x / Math.hypot(VIEW.x, VIEW.z);
const VZ = VIEW.z / Math.hypot(VIEW.x, VIEW.z);
const FACE = Math.atan2(VX, VZ);

/**
 * Franja entre el cruce y la cámara: queda baja para que nada tape a tu
 * personaje cuando la isla es fondo del editor o de la rutina (island-backdrop.test).
 */
function inSightline(x: number, z: number) {
  const dx = x - HUB[0];
  const dz = z - HUB[1];
  return dx * VX + dz * VZ > 2 && Math.abs(dx * VZ - dz * VX) < 1.2;
}

export function movimiento(k: Kit): IslandLayout {
  valleGround(k, '#A3D36B', '#B5DB7A', behindValley);
  const clear = pave(k);
  valleRiver(k, clear);
  valleBackdrop(k);
  bridge(k);
  terrace(k);
  restNook(k);
  const free = (x: number, z: number) => clear(x, z) && !inRiver(x, z, 0.35) && !within(DECK, x, z, 0.5) && !within(BRIDGE, x, z, 0.4) && !behindValley(x, z) && !inSightline(x, z);

  // Árboles en capas: grandes al frente y a los lados, frutales y uno en flor en los prados.
  for (const [x, z, h, c1, c2, fruit] of [
    [2.6, 10.2, 2.5, C.green, C.green2], [12.6, 5.0, 2.2, '#3F9B50', '#5CB860'], [13.6, 9.8, 2.0, C.green, C.green2], [5.0, 12.6, 2.1, '#4E9F48', '#79C25A'],
    [14.5, 1.2, 2.4, '#3F9B50', '#5CB860'], [2.4, -4.8, 2.2, C.green, C.green2], [8.2, -8.0, 1.9, '#4E9F48', '#79C25A'], [3.8, -7.8, 1.8, C.green, C.green2, '#F59E0B'],
    [-2.6, 5.8, 1.8, '#4E9F48', '#79C25A'], [-9.6, -2.6, 2.2, C.green, C.green2], [-7.4, 0.4, 1.9, '#F2A7C3', '#F7C6D9'], [-9.8, 3.8, 2.3, '#3F9B50', '#5CB860'],
    [-7.0, 7.0, 2.0, C.green, C.green2, '#E5484D'], [-10.2, 7.8, 1.8, '#4E9F48', '#79C25A'], [-13.6, 1.0, 2.4, C.green, C.green2], [-13.4, 6.4, 2.0, '#3F9B50', '#5CB860'],
    [-12.8, 12.6, 2.2, C.green, C.green2], [-8.0, 12.6, 1.9, '#4E9F48', '#79C25A'], [-5.6, 12.8, 1.7, '#F2A7C3', '#F7C6D9'],
  ] as const) {
    k.tree(x, z, h, c1, c2, fruit);
    // Sombra suave bajo la copa: el pasto un poco más oscuro.
    k.b.box(1.8, 0.02, 1.8, '#86BE58', x + 0.15, 0, z - 0.1);
  }
  for (const [x, z] of [[6.2, 9.6], [11.2, 7.6], [1.8, -1.6], [8.8, -6.2], [-12.6, -3.4], [-6.0, -4.2], [12.6, 12.6]] as const) k.bush(x, z, '#5AAE4E', k.pick(ROSES));
  k.flowerBed(6.2, 7.2, 0.8, 1.8);
  k.flowerBed(11.0, 2.2, 1.8, 0.8);
  k.flowerBed(12.2, 0.2, 0.8, 1.6);
  k.flowerBed(4.4, 7.9, 1.6, 0.8);
  drinkingFountain(k, 10.9, -1.0);
  sprinkle(k, k.b, 110, free);

  // Faroles de madera junto a las veredas (se encienden con la esfera).
  for (const [x, z] of [[6.9, 8.8], [2.6, 1.9], [-3.6, 4.0], [-5.8, -1.6], [-10.9, 4.4], [9.4, -1.2], [-10.9, -4.4]] as const) k.lantern(x, z, LANTERN);

  // Vecinos: una vecina sube los brazos sentada en la terraza, otro descansa mirando el río
  // y dos pasean despacio por el prado (uno con bastón).
  armchair(k, 10.95, -4.15, 0.6, true);
  armchair(k, 13.05, -4.45, 0.4);
  k.bench(-6.0, 5.0, Math.PI / 2, 1);
  k.walker(LOOP, 0.42, 0.1, true, true);
  k.walker(LOOP, 0.55, 0.62, true);

  // Patos en el recodo del río, río arriba del puente.
  const duck = () =>
    blockGroup((d) => {
      d.box(0.3, 0.18, 0.42, C.white, 0, 0, 0).box(0.16, 0.18, 0.16, C.white, 0, 0.14, 0.16).box(0.06, 0.05, 0.1, '#F59E0B', 0, 0.22, 0.27);
    });
  const pond: Pt[] = [[-3.0, -1.0], [0.5, -1.0], [0.5, 0.1], [-3.0, 0.1]];
  k.mover(duck(), pond, 0.3, 0, WATER_Y);
  k.mover(duck(), pond, 0.3, 0.08, WATER_Y);

  // Con la esfera: más flores (2), banderines en la viga de atrás de la pérgola (3) y rosas doradas en el arco (4).
  sprinkle(k, k.deco(2), 80, free);
  k.bunting(DECK[0] + 0.25, DECK[1] + 0.25, DECK[2] - 0.25, DECK[1] + 0.25, 3, 2.3);
  for (const [y, z] of [[2.2, 1.82], [1.4, 4.18], [ARCH_Y + 0.2, 2.4], [ARCH_Y + 0.2, 3.7], [2.7, 4.18]] as const) k.deco(4).box(0.18, 0.18, 0.18, '#FCD34D', 0.12, y, z);
  k.deco(4).box(0.16, 0.06, 0.16, '#E0A830', 12.0, DECK_Y + 0.62, -4.5).box(0.1, 0.16, 0.1, '#FCD34D', 12.0, DECK_Y + 0.68, -4.5);
  sprinkle(k, k.deco(4), 30, free);

  return {
    heart: [3.0, 0.8, -1.5],
    insideDist: 18,
    route: [[8.4, 8.4], [7.0, 5.6], [...HUB]],
    orb: [...ORB],
  };
}

/** Distancia de un punto al segmento a-b. */
function segDist(x: number, z: number, a: Pt, b: Pt) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}

const CELL = 0.6;

/**
 * Veredas de lajas sobre una grilla: las diagonales quedan escalonadas, como un
 * sendero de piedras, y nunca se pisan dos lajas. Devuelve dónde el pasto está libre.
 */
function pave(k: Kit): (x: number, z: number) => boolean {
  const cells = new Map<string, Pt>();
  const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (const [pts, w] of WALKS) {
    for (let s = 0; s < Math.max(1, pts.length - 1); s++) {
      const a = pts[s]!;
      const b = pts[Math.min(s + 1, pts.length - 1)]!;
      for (let i = Math.floor((Math.min(a[0], b[0]) - w) / CELL); i <= Math.ceil((Math.max(a[0], b[0]) + w) / CELL); i++) {
        for (let j = Math.floor((Math.min(a[1], b[1]) - w) / CELL); j <= Math.ceil((Math.max(a[1], b[1]) + w) / CELL); j++) {
          const x = (i + 0.5) * CELL;
          const z = (j + 0.5) * CELL;
          if (segDist(x, z, a, b) <= w / 2 && (!inRiver(x, z) || within(BRIDGE, x, z))) cells.set(key(x, z), [x, z]);
        }
      }
    }
  }
  for (const [x, z] of cells.values()) k.b.box(CELL - 0.06, 0.05, CELL - 0.06, k.pick(PAVERS), x, 0, z);
  const paved = (x: number, z: number) => cells.has(key(x, z));
  return (x, z) => !paved(x, z) && !paved(x + 0.35, z) && !paved(x - 0.35, z) && !paved(x, z + 0.35) && !paved(x, z - 0.35);
}

/** Flores sueltas en los prados. */
function sprinkle(k: Kit, b: BlockBatch, n: number, free: (x: number, z: number) => boolean) {
  for (let i = 0; i < n; i++) {
    const [x0, z0, x1, z1] = k.pick(MEADOWS);
    const x = k.rnd(x0, x1);
    const z = k.rnd(z0, z1);
    if (free(x, z)) k.flower(b, x, z);
  }
}

/** Puente de piedra con un arco pequeño sobre el agua, faroles en las esquinas y un arco de rosas (Caminar). */
function bridge(k: Kit) {
  const { b, fol } = k;
  const [x0, z0, x1, z1] = BRIDGE;
  b.box(x1 - x0, 0.25, z1 - z0, STONE, 0, -0.25, (z0 + z1) / 2);
  for (const fz of [z0 + 0.12, z1 - 0.12]) {
    for (const s of [-1, 1]) {
      b.box(0.36, -0.25 - WATER_Y, 0.24, STONE_DARK, s * 0.92, WATER_Y, fz);
      b.box(0.3, 0.12, 0.24, STONE_DARK, s * 0.6, -0.37, fz);
    }
    // Pretil con su remate y pilares con farolito.
    b.box(x1 - x0, 0.42, 0.24, STONE, 0, 0, fz).box(x1 - x0 + 0.2, 0.08, 0.32, '#E8DFCF', 0, 0.42, fz);
    for (const s of [-1, 1]) {
      b.box(0.38, 0.72, 0.38, STONE_DARK, s * (x1 + 0.05), 0, fz);
      k.light(0.24, 0.22, 0.24, s * (x1 + 0.05), 0.72, fz, k.autoLevel(), LANTERN);
    }
  }
  // Arco de rosas sobre el puente: alto, para que la marca dorada de tu personaje gire bajo la viga.
  const posts = [z0 + 0.12, z1 - 0.12];
  for (const pz of posts) b.box(0.16, ARCH_Y - 0.5, 0.16, TIMBER, 0, 0.5, pz);
  b.box(0.2, 0.18, z1 - z0 + 0.3, TIMBER_DARK, 0, ARCH_Y, 3.0).box(0.16, 0.12, z1 - z0 - 0.5, TIMBER, 0, ARCH_Y + 0.18, 3.0);
  for (const pz of posts) {
    fol.box(0.34, 1.4, 0.34, LEAVES[0]!, 0, 1.0, pz).box(0.3, 0.9, 0.3, LEAVES[1]!, 0, 2.4, pz);
    for (const y of [1.15, 1.7, 2.3, 2.9]) fol.box(0.14, 0.14, 0.14, k.pick(ROSES), 0.16, y, pz + (k.rand() - 0.5) * 0.2);
  }
  for (let z = z0 + 0.3; z < z1 - 0.2; z += 0.45) {
    fol.box(0.34, 0.24, 0.34, k.pick(LEAVES), 0, ARCH_Y + 0.12, z);
    if (k.rand() < 0.7) fol.box(0.14, 0.14, 0.14, k.pick(ROSES), 0.17, ARCH_Y + 0.14, z);
  }
  // Letrero de la caminata sobre la viga, mirando a la cámara.
  b.box(0.86, 0.46, 0.06, CORAL, 0, ARCH_Y + 0.3, 3.0, FACE);
  const [ix, iz] = place(0, 3.0, FACE)(0, 0.04);
  k.pixels(WALK_ICON, { O: CREAM }, ix, ARCH_Y + 0.34, iz, 0.065, FACE, undefined, 0.03);
}

/** Terraza de madera con pérgola florida, banca con cojines y sillones firmes al sol (Mover brazos). */
function terrace(k: Kit) {
  const { b, fol } = k;
  const [x0, z0, x1, z1] = DECK;
  const cx = (x0 + x1) / 2;
  b.box(x1 - x0, DECK_Y, z1 - z0, TIMBER_DARK, cx, 0, (z0 + z1) / 2);
  for (let z = z0 + 0.21; z < z1; z += 0.42) b.box(x1 - x0 - 0.06, 0.012, 0.38, k.pick(PLANKS), cx, DECK_Y, z);
  // Muro bajo al fondo con flores encima: cierra la terraza sin tapar el valle.
  b.box(x1 - x0 + 0.6, 0.9, 0.36, '#E6D8BC', cx, 0, z0 - 0.2).box(x1 - x0 + 0.7, 0.08, 0.44, '#F1E6D2', cx, 0.9, z0 - 0.2);
  for (let x = x0 - 0.1; x < x1 + 0.3; x += 0.55) {
    fol.box(0.42, 0.28, 0.34, k.pick(LEAVES), x, 0.98, z0 - 0.2);
    if (k.rand() < 0.6) fol.box(0.14, 0.14, 0.14, k.pick(ROSES), x + 0.1, 1.22, z0 - 0.1);
  }
  // Pérgola sobre la parte de atrás: los sillones quedan al sol y se ven desde la cámara.
  const front = z0 + 1.65;
  for (const px of [x0 + 0.25, x1 - 0.25]) for (const pz of [z0 + 0.25, front]) b.box(0.22, 2.3, 0.22, TIMBER, px, DECK_Y, pz);
  for (const pz of [z0 + 0.25, front]) b.box(x1 - x0, 0.18, 0.2, TIMBER_DARK, cx, DECK_Y + 2.3, pz);
  for (let x = x0 + 0.4; x < x1 - 0.2; x += 0.5) b.box(0.12, 0.1, 2.0, TIMBER, x, DECK_Y + 2.48, z0 + 0.95);
  for (let x = x0 + 0.3; x < x1; x += 0.6) {
    fol.box(0.46, 0.26, 0.5, k.pick(LEAVES), x, DECK_Y + 2.56, z0 + 0.3 + k.rand() * 1.4);
    if (k.rand() < 0.65) fol.box(0.15, 0.15, 0.15, k.pick(ROSES), x + 0.15, DECK_Y + 2.66, front - 0.1);
  }
  for (const px of [x0 + 0.25, x1 - 0.25]) {
    fol.box(0.34, 1.5, 0.34, LEAVES[1]!, px, DECK_Y + 0.9, front + 0.05);
    fol.box(0.15, 0.15, 0.15, k.pick(ROSES), px + 0.17, DECK_Y + 1.5, front + 0.15);
  }
  // Guirnalda de foquitos cálidos colgando de la viga del frente (se encienden con la isla activa).
  let prev: [number, number] | null = null;
  for (let i = 0; i <= 8; i++) {
    const x = x0 + 0.55 + (i / 8) * (x1 - x0 - 1.1);
    const y = DECK_Y + 2.26 - Math.sin((i / 8) * Math.PI) * 0.28;
    k.light(0.09, 0.12, 0.09, x, y - 0.12, front + 0.2, 1, LANTERN);
    if (prev) b.boxC(Math.hypot(x - prev[0], y - prev[1]), 0.02, 0.02, '#4A3A2C', (x + prev[0]) / 2, (y + prev[1]) / 2, front + 0.2, 0, 0, Math.atan2(y - prev[1], x - prev[0]));
    prev = [x, y];
  }
  // Farol que cuelga de la viga del frente.
  b.box(0.03, 0.36, 0.03, C.metal, cx, DECK_Y + 1.94, front);
  k.light(0.26, 0.32, 0.26, cx, DECK_Y + 1.62, front, k.autoLevel(), LANTERN);
  // Banca larga con cojines bajo la pérgola.
  b.box(3.4, 0.22, 0.6, TIMBER, cx, DECK_Y, z0 + 0.75).box(3.3, 0.08, 0.5, CREAM, cx, DECK_Y + 0.22, z0 + 0.77);
  ['#5B8FD8', CORAL, CREAM, CORAL].forEach((c, i) => b.box(0.62, 0.42, 0.14, c, cx - 1.2 + i * 0.8, DECK_Y + 0.3, z0 + 0.5));
  // Mesita entre los sillones: taza azul, libro y una jarra de agua.
  const tx = 12.0;
  const tz = -4.5;
  b.box(0.12, 0.5, 0.12, TIMBER_DARK, tx, DECK_Y, tz).box(0.62, 0.06, 0.4, TIMBER, tx, DECK_Y + 0.5, tz).box(0.4, 0.06, 0.62, TIMBER, tx, DECK_Y + 0.5, tz);
  b.box(0.12, 0.12, 0.12, '#3B6FD8', tx - 0.14, DECK_Y + 0.56, tz + 0.1).box(0.26, 0.06, 0.2, '#E8B04A', tx + 0.1, DECK_Y + 0.56, tz - 0.08);
  b.box(0.14, 0.22, 0.14, '#9ED8F5', tx + 0.12, DECK_Y + 0.56, tz + 0.16);
  // Macetones de barro con flores: en las esquinas del frente y junto al sillón vacío.
  for (const [px, pz] of [[x0 + 0.3, z1 - 0.3], [x1 - 0.3, z1 - 0.3], [x1 - 0.3, -4.0]] as const) {
    b.box(0.5, 0.42, 0.5, '#C8643A', px, DECK_Y, pz).box(0.56, 0.06, 0.56, '#D9794A', px, DECK_Y + 0.42, pz);
    fol.box(0.44, 0.3, 0.44, LEAVES[0]!, px, DECK_Y + 0.46, pz);
    for (const [dx, dz] of [[0.12, 0.1], [-0.1, -0.05], [0.05, -0.15]] as const) fol.box(0.13, 0.13, 0.13, k.pick(ROSES), px + dx, DECK_Y + 0.74, pz + dz);
  }
  // Letrero al costado del escalón: una figura con los brazos arriba.
  const [sx, sz] = [x0 - 0.35, -5.3];
  b.box(0.1, 1.1, 0.1, TIMBER_DARK, sx, 0, sz).box(0.6, 0.55, 0.06, CREAM, sx, 0.85, sz, FACE);
  const [ix, iz] = place(sx, sz, FACE)(0, 0.04);
  k.pixels(ARMS_ICON, { O: CORAL }, ix, 0.9, iz, 0.065, FACE, undefined, 0.03);
}

/** Bebedero de piedra junto al camino: moverse también es tomar agua. */
function drinkingFountain(k: Kit, x: number, z: number) {
  k.b.box(0.7, 0.18, 0.7, STONE_DARK, x, 0, z).box(0.36, 0.72, 0.36, STONE, x, 0.18, z).box(0.62, 0.14, 0.5, STONE, x, 0.9, z);
  k.b.box(0.46, 0.04, 0.34, '#7CCDF2', x, 1.0, z).box(0.06, 0.16, 0.06, C.metal, x - 0.18, 1.04, z);
}

/** Sillón firme de madera con cojines, mirando a +z local (girado r). `sitter`: una vecina sube los brazos despacio. */
function armchair(k: Kit, x: number, z: number, r: number, sitter = false) {
  const at = place(x, z, r);
  const box = (w: number, h: number, d: number, c: string, lx: number, y: number, lz: number) => {
    const [px, pz] = at(lx, lz);
    k.b.box(w, h, d, c, px, DECK_Y + y, pz, r);
  };
  box(0.66, 0.16, 0.58, TIMBER, 0, 0, 0);
  box(0.52, 0.06, 0.5, CORAL, 0, 0.16, 0.03);
  box(0.66, 0.66, 0.1, TIMBER, 0, 0, -0.27);
  box(0.5, 0.36, 0.08, CORAL, 0, 0.24, -0.19);
  for (const s of [-1, 1]) box(0.08, 0.38, 0.58, TIMBER_DARK, s * 0.33, 0, 0);
  if (!sitter) return;
  const [px, pz] = at(0, 0.02);
  k.npc(px, pz, r, 'armRaise').root.position.y = DECK_Y;
}

/** Rincón para descansar: banca ancha con cojines a la sombra de un árbol en flor, lavanda y su letrero. */
function restNook(k: Kit) {
  const [x, z] = REST;
  const at = place(x, z, FACE);
  const box = (w: number, h: number, d: number, c: string, lx: number, y: number, lz: number) => {
    const [px, pz] = at(lx, lz);
    k.b.box(w, h, d, c, px, y, pz, FACE);
  };
  for (const lx of [-0.72, 0.72]) box(0.12, 0.6, 0.52, TIMBER_DARK, lx, 0, 0);
  box(1.5, 0.08, 0.52, TIMBER, 0, 0.2, 0);
  box(1.36, 0.08, 0.44, CREAM, 0, 0.28, 0.03);
  box(1.5, 0.5, 0.08, TIMBER, 0, 0.3, -0.24);
  box(0.46, 0.36, 0.12, '#5B8FD8', -0.38, 0.36, -0.15);
  box(0.46, 0.36, 0.12, CORAL, 0.38, 0.36, -0.15);
  // Árbol en flor al costado (da sombra), jardinera de piedra con lavanda y el letrero.
  const [tx, tz] = at(1.75, -0.25);
  k.tree(tx, tz, 2.1, '#F2A7C3', '#F7C6D9');
  const [lx, lz] = at(-1.3, -0.15);
  k.b.box(0.8, 0.42, 0.7, STONE, lx, 0, lz).box(0.7, 0.06, 0.6, C.soil, lx, 0.38, lz);
  for (let i = 0; i < 7; i++) k.fol.box(0.08, 0.36 + (i % 3) * 0.08, 0.08, i % 2 ? '#9B7FD6' : '#8A6CC8', lx - 0.27 + i * 0.09, 0.44, lz + ((i % 3) - 1) * 0.16);
  const [px, pz] = at(1.0, 0.62);
  k.b.box(0.1, 1.0, 0.1, TIMBER_DARK, px, 0, pz).box(0.56, 0.46, 0.06, CREAM, px, 0.75, pz, FACE);
  const [ix, iz] = place(px, pz, FACE)(0, 0.04);
  k.pixels(REST_ICON, { O: '#5B8FD8' }, ix, 0.82, iz, 0.065, FACE, undefined, 0.03);
}
