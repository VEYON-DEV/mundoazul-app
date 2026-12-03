import { AT_PORTAL, C, type IslandLayout, type Kit, place, PORTAL_AT, type Pt, VIEW } from '../kit';
import { stationsOf } from '../stations';
import { bosqueLibrary } from './mente-biblioteca';
import { bosqueFern, bosqueFireflies, bosqueLavender, bosqueRidge, bosqueTree, CASTLE } from './mente-paisaje';
import { bosqueBridge, bosqueFall, bosqueGround, bosqueRimFlowers, bosqueWater, inStream, MOSS, WATER, WATER_TOP } from './mente-suelo';

/*
 * Bosque de la Mente: un bosque luminoso de la memoria y la atención. Se entra
 * cruzando el arroyo por un puentecito; adelante, el claro con la Esfera y la
 * vereda al árbol-biblioteca (Leer). A la derecha, el jardín de piedras para
 * tocar con el juego de parejas (Recordar); a la izquierda, el peñón con su
 * cascada y el mirador del catalejo (Descubrir). Al fondo, capas de árboles y
 * cerros. Lo alto queda atrás, lo bajo cerca de la cámara y las veredas libres.
 */

const PATH = ['#E8D6AE', '#DCC79A', '#EEDFBD', '#D2BC8E'];
const STONE = ['#CBBFA6', '#B9AC92', '#D8CDB6', '#C2B59B'];
const ROCK = ['#B7A68C', '#A89679', '#C2B298'];
const LILAC = '#8C6CF0';
const SUNLIT = '#A6D877';

/** Dibujos de las fichas y piedras de memoria (3×3). */
const GLYPHS = { flor: ['.P.', 'PYP', '.P.'], sol: ['O.O', '.Y.', 'O.O'], hoja: ['..G', '.G.', 'G..'] } as const;
const GLYPH_PAL: Record<string, string> = { P: '#9B6BE8', Y: '#F6C445', O: '#F29A2E', G: '#3E9F4A' };

/** Giro de lo que debe dar la cara a la cámara. */
const FACE = Math.atan2(VIEW.x, VIEW.z);
/** Lo que mira la cámara al entrar: el claro entre la Esfera, la biblioteca y el jardín. */
const HEART = [0.4, 0.9, -2.2] as const;
/** Final de la ruta de entrada: de aquí salen las veredas a cada estación. */
const HUB: Pt = [1.6, 0.6];
/** El puente sobre el arroyo, en la ruta: punta del claro y punta de la entrada. */
const BRIDGE: readonly [Pt, Pt] = [[2.17, 1.42], [3.6, 3.47]];

export function mente(k: Kit): IslandLayout {
  const { b } = k;
  const route: Pt[] = [[8.0, 9.2], [4.8, 5.2], HUB];
  const walks: Pt[][] = [[AT_PORTAL, [PORTAL_AT.x, PORTAL_AT.z + 1.2], ...route], ...stationsOf('mente', HEART).map((s) => [HUB, ...s.path])];
  /** Lejos de toda vereda por donde camina tu personaje (r: medio ancho de lo que se pone). */
  const offWalks = (x: number, z: number, r: number) => walks.every((line) => line.every((a, i) => !line[i + 1] || segDist(x, z, a, line[i + 1]!) > r + 0.75));
  const clear = (x: number, z: number, r: number) => offWalks(x, z, r) && !inStream(x, z, r * 0.5);

  const canBloom = (x: number, z: number) => offWalks(x, z, 0.2);
  bosqueGround(k, '#7CC062', '#8FCC6C', canBloom);
  // Sol que entra entre las copas: manchas cálidas en los claros.
  for (const [x, z, w, d] of [[0.3, -3.4, 2.4, 1.4], [4.0, -0.8, 2.2, 1.6], [7.6, 0.8, 2.0, 1.0], [-6.4, -0.8, 2.0, 1.6], [5.6, 7.0, 2.4, 1.6], [-3.0, 6.6, 2.2, 1.8], [-1.4, 4.4, 1.6, 1.0]] as const) {
    if (!inStream(x, z, Math.max(w, d) / 2)) b.box(w, 0.02, d, SUNLIT, x, 0, z);
  }

  // Veredas de lajas: desde el portal hasta el puente, del puente al claro y a cada estación.
  path(k, [[PORTAL_AT.x, PORTAL_AT.z - 0.6], route[0]!, route[1]!, BRIDGE[1]]);
  path(k, [BRIDGE[0], HUB]);
  for (const line of walks.slice(1)) path(k, line);
  for (const [x, z] of [[1.0, -0.2], [2.2, 0.2], [1.1, 0.9]] as const) b.box(0.6, 0.045, 0.56, k.pick(PATH), x, 0, z, k.rand());

  // El arroyo (las piedras de la orilla no tapan veredas) y el puente de la entrada.
  bosqueWater(k, (x, z) => offWalks(x, z, 0.25));
  bosqueBridge(k, BRIDGE[0], BRIDGE[1]);

  bosqueLibrary(k);
  memoryGarden(k);
  lookout(k);
  bosqueRidge(k);

  // Capas del bosque: atrás y a los lados, árboles grandes; adelante, solo plantas bajas.
  for (const [x, z, h, kind, s] of [
    [-6.6, -9.4, 4.0, 'verde', 1], [4.2, -11.0, 4.2, 'violeta', 1.1], [7.8, -7.8, 3.6, 'verde', 1], [12.0, -6.4, 3.8, 'violeta', 1], [12.8, -1.4, 3.2, 'verde', 0.9],
    [-10.0, -4.6, 3.6, 'violeta', 1], [-10.2, 1.4, 3.4, 'verde', 1], [-8.2, 5.8, 3.8, 'violeta', 1.1], [-11.6, 9.8, 3.2, 'verde', 1], [-4.6, 9.8, 3.6, 'verde', 1],
    [-0.6, 12.6, 3.0, 'violeta', 0.9], [4.6, 12.4, 3.2, 'violeta', 0.9], [13.0, 14.0, 3.0, 'verde', 0.8],
  ] as const) {
    if (clear(x, z, 1.4 * s)) bosqueTree(k, x, z, h, kind, s);
  }
  for (const [x, z, s] of [
    [-1.4, 3.6, 1], [0.9, 4.0, 0.9], [-3.6, 2.8, 1], [-5.9, 0.2, 1.1], [-6.1, -2.2, 1], [9.9, 1.8, 1], [10.9, 4.4, 1.1], [6.6, 4.4, 0.9], [2.0, 6.6, 1.1], [1.0, 5.6, 1],
    [-4.2, 6.2, 1.1], [-7.6, 2.6, 1], [-9.4, -2.4, 1], [11.6, -4.4, 1], [12.6, 1.0, 1], [-2.0, 8.0, 1.1], [4.6, 9.6, 1], [2.9, -5.8, 0.9], [-3.4, -8.6, 1], [5.6, -5.6, 0.9], [-2.6, 4.8, 1],
  ] as const) {
    if (clear(x, z, 0.9 * s)) bosqueFern(k, x, z, s);
  }
  for (const [x, z] of [[5.4, -4.5], [9.6, -4.5], [10.8, -3.4], [11.0, -2.0], [3.9, -5.3], [2.0, 4.6], [9.8, 0.6], [-1.0, 5.6], [12.2, 3.0]] as const) {
    if (clear(x, z, 0.3)) bosqueLavender(k, x, z);
  }
  for (const [x, z, s] of [[-2.6, 5.0, 0.9], [3.2, 7.6, 1.1], [-8.8, -0.6, 1.0], [12.6, -3.4, 0.8], [-7.8, -3.0, 0.7]] as const) {
    if (!clear(x, z, s * 0.7)) continue;
    b.box(s, s * 0.7, s * 0.9, k.pick(ROCK), x, 0, z, k.rand()).box(s * 0.8, 0.12, s * 0.7, k.pick(MOSS), x, s * 0.7, z, k.rand());
  }
  for (const [x, z] of [[-7.6, -2.4], [-9.4, -3.8], [3.4, -6.6], [-3.2, 7.2]] as const) {
    for (const [dx, dz, s] of [[0, 0, 1], [0.3, 0.2, 0.7], [-0.2, 0.3, 0.55]] as const) {
      b.box(0.12 * s, 0.26 * s, 0.12 * s, '#F6EBDD', x + dx, 0, z + dz).box(0.4 * s, 0.16 * s, 0.4 * s, '#E5484D', x + dx, 0.26 * s, z + dz);
    }
  }
  k.lantern(0.4, 1.2, '#FFD98A');
  k.lantern(9.4, -0.6, '#FFD98A');
  k.lantern(4.2, -4.4, '#F7C1E4');
  k.lantern(-1.2, -4.4, '#E2D0FF');

  // Luciérnagas: pocas siempre; más con cada nivel de la esfera.
  bosqueFireflies(k, -0.6, -5.8, 2.6, 8, 1.2, 4.2);
  bosqueFireflies(k, 0.6, 3.0, 1.8, 5, 0.4, 1.6);
  bosqueFireflies(k, 8.4, -2.8, 2.4, 5, 0.6, 2.2);
  bosqueFireflies(k, -4.6, -2.6, 1.6, 4, 0.4, 2.0);
  bosqueFireflies(k, -6.0, 5.0, 3.0, 4);
  bosqueFireflies(k, 11.0, 4.5, 2.4, 4);

  // Vecinos: leyendo en la terraza, descansando junto al jardín y paseando.
  b.box(1.0, 0.22, 0.7, '#3B6FD8', -2.2, 0.22, -5.1, 0.3).box(1.06, 0.04, 0.74, '#F6EBDD', -2.2, 0.3, -5.1, 0.3);
  k.npc(-2.2, -5.1, 0.45, 'sit', true, { hand: 'libro' }).root.position.y = 0.22;
  k.npc(-0.9, -8.2, 0.15, 'read', true, { hand: 'libro' }).root.position.y = 0.22;
  k.npc(-1.5, -7.25, 0.25, 'read', false, { hand: 'libro' }).root.position.y = 4.4;
  k.bench(3.9, -2.3, 0, 1);
  k.walker([[4.6, 5.0], [7.8, 9.0]], 0.5, 0.2, true);
  k.walker([[2.6, 0.3], [6.4, -0.3]], 0.45, 0.6, false);

  // Con la esfera: canteros de flores (2), más flores en el borde (2 y 4).
  k.flowerBed(-2.0, -3.9, 1.6, 0.6, 2);
  k.flowerBed(3.2, -4.0, 1.6, 0.6, 2);
  bosqueRimFlowers(k, k.deco(2), k.size * 1.4, canBloom);
  bosqueRimFlowers(k, k.deco(4), 18, canBloom);

  return { heart: HEART, insideDist: 26, route, orb: [-1, -1.3] };
}

/** Distancia de (x, z) al tramo a–c. */
function segDist(x: number, z: number, a: Pt, c: Pt): number {
  const [dx, dz] = [c[0] - a[0], c[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** Vereda de lajas: dos por fila, un poco desparejas, con pasto entre ellas (salta el agua). */
function path(k: Kit, pts: readonly Pt[]) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, c] = [pts[i]!, pts[i + 1]!];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const ry = Math.atan2(c[0] - a[0], c[1] - a[1]);
    const at = place(a[0], a[1], ry);
    for (let s = i === 0 ? 0 : 0.45, row = 0; s <= len; s += 0.6, row++) {
      for (const lx of [-0.33, 0.33]) {
        const [x, z] = at(lx + (row % 2) * 0.12 - 0.06, s);
        if (!inStream(x, z, 0.35)) k.b.box(0.56 + k.rand() * 0.08, 0.04 + k.rand() * 0.016, 0.52, k.pick(PATH), x, 0, z, ry + (k.rand() - 0.5) * 0.14);
      }
    }
  }
}

/** Dibujo de 3×3 sobre una cara de arriba (las fichas de la mesa). */
function glyphTop(b: Kit['b'], rows: readonly string[], x: number, y: number, z: number) {
  rows.forEach((row, j) => {
    for (let i = 0; i < 3; i++) {
      const c = GLYPH_PAL[row[i] ?? '.'];
      if (c) b.box(0.12, 0.025, 0.12, c, x + (i - 1) * 0.12, y, z + (j - 1) * 0.12);
    }
  });
}

/**
 * Recordar: la mesa de piedra del juego de parejas (la estación se para al
 * frente), piedras-rompecabezas grandes para tocar con su dibujo tallado, una
 * pieza de rompecabezas gigante y un murito de piedra seca con lavanda.
 */
function memoryGarden(k: Kit) {
  const { b } = k;
  const [tx, tz] = [7.4, -1.45];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (k.rand() < 0.8) b.box(0.9, 0.035 + k.rand() * 0.015, 0.88, k.pick(STONE), 5.9 + i, 0, -3.2 + j);
  // Mesa con las fichas: dos flores y dos soles ya hacen pareja; las violetas siguen boca abajo.
  b.box(1.9, 0.48, 0.9, '#BCAE93', tx, 0, tz).box(2.4, 0.12, 1.3, '#E2D6BE', tx, 0.48, tz);
  (['flor', null, 'sol', 'flor', null, 'hoja', null, 'sol'] as const).forEach((g, i) => {
    const [x, z] = [tx - 0.81 + (i % 4) * 0.54, tz + (i < 4 ? 0.3 : -0.3)];
    b.box(0.46, 0.06, 0.46, g ? '#FBF3E2' : LILAC, x, 0.6, z);
    if (g) glyphTop(b, GLYPHS[g], x, 0.66, z);
    else b.box(0.18, 0.02, 0.18, '#C9B6FA', x, 0.66, z);
  });
  b.box(0.42, 0.22, 0.42, ROCK[1]!, tx, 0, tz - 1.15);
  k.npc(tx, tz - 1.15, 0, 'sit');

  for (const [x, z, s, g, r] of [[5.6, -3.2, 1.1, 'sol', 0.25], [9.7, -2.7, 1.2, 'flor', -0.3], [8.7, -4.1, 0.95, 'hoja', 0.1], [5.9, -4.7, 0.9, null, 0.4], [10.7, -1.0, 0.85, 'flor', -0.5], [10.6, 0.5, 0.7, 'sol', 0.2]] as const) {
    b.box(s, s, s, k.pick(STONE), x, 0, z, r);
    if (k.rand() < 0.6) b.box(s * 0.85, 0.1, s * 0.8, k.pick(MOSS), x, s, z, r);
    if (!g) continue;
    const [gx, gz] = place(x, z, r)(0, s / 2 + 0.02);
    k.pixels(GLYPHS[g], GLYPH_PAL, gx, s / 2 - 0.3, gz, 0.2, r);
  }
  // Pieza de rompecabezas gigante, de cara a la cámara.
  const at = place(7.4, -4.25, FACE);
  for (const [w, h, d, c, lx, y, lz] of [[1.1, 1.1, 0.22, LILAC, 0, 0, 0], [0.4, 0.34, 0.22, LILAC, 0.05, 1.1, 0], [0.34, 0.4, 0.22, LILAC, 0.72, 0.36, 0], [0.9, 0.9, 0.04, '#A58BF4', 0, 0.1, 0.12]] as const) {
    const [x, z] = at(lx, lz);
    b.box(w, h, d, c, x, y, z, FACE);
  }
  // Murito de piedra seca detrás del jardín.
  const dryStone = (x: number, z: number) => {
    const h = 0.4 + k.rand() * 0.12;
    b.box(0.76, h, 0.6, k.pick(ROCK), x, 0, z, (k.rand() - 0.5) * 0.3);
    if (k.rand() < 0.5) b.box(0.6, 0.08, 0.5, k.pick(MOSS), x, h, z);
  };
  for (let x = 4.6; x < 11.2; x += 0.8 + k.rand() * 0.15) dryStone(x, -5.25);
  for (let z = -4.4; z < -1.4; z += 0.8 + k.rand() * 0.15) dryStone(11.7, z);
}

/**
 * Descubrir: el peñón en estratos con musgo, su cascada que cae a la poza del
 * arroyo y, arriba, el mirador con baranda y un catalejo que apunta al
 * castillito de los cerros, con una exploradora mirando.
 */
function lookout(k: Kit) {
  const { b } = k;
  b.box(3.6, 0.8, 2.9, ROCK[0]!, -5.6, 0, -5.35).box(3.5, 0.75, 2.8, ROCK[1]!, -5.62, 0.8, -5.4).box(3.6, 0.65, 2.9, ROCK[2]!, -5.6, 1.55, -5.35);
  b.box(3.7, 0.14, 3.0, MOSS[0]!, -5.6, 2.2, -5.35);
  b.box(2.6, 1.0, 1.9, ROCK[1]!, -6.0, 2.34, -5.85).box(2.7, 0.12, 2.0, MOSS[1]!, -6.0, 3.34, -5.85);
  for (const [x, l] of [[-7.0, 1.1], [-6.2, 0.7], [-5.4, 1.4]] as const) b.box(0.14, l, 0.06, MOSS[0]!, x, 2.34 - l, -3.87);
  // La cascada: canal en el escalón y caída a la poza.
  b.box(0.8, 0.06, 1.0, WATER, -4.4, 2.32, -4.4);
  bosqueFall(k, -4.4, -3.82, 0.8, 2.38, WATER_TOP, 0);
  // Escalera de mano por el costado.
  for (const z of [-4.5, -5.0]) b.box(0.06, 2.6, 0.06, C.woodDark, -3.76, 0, z);
  for (let y = 0.35; y < 2.5; y += 0.4) b.box(0.05, 0.05, 0.56, C.wood, -3.76, y, -4.75);

  // Mirador: tablado, baranda, catalejo hacia el castillito y la exploradora.
  const top = 3.54;
  b.box(2.0, 0.08, 1.4, C.wood, -6.0, top - 0.08, -5.7);
  for (const [x, z] of [[-6.9, -5.0], [-6.0, -5.0], [-5.1, -5.0], [-5.0, -5.7], [-5.0, -6.35]] as const) b.box(0.08, 0.52, 0.08, C.woodDark, x, top, z);
  b.box(1.9, 0.06, 0.06, C.wood, -6.0, top + 0.46, -5.0).box(0.06, 0.06, 1.4, C.wood, -5.0, top + 0.46, -5.7);
  const [tx, tz] = [-6.3, -6.0];
  for (const [dx, dz, rx, rz] of [[0.16, 0, 0, 0.22], [-0.16, 0, 0, -0.22], [0, 0.16, -0.22, 0]] as const) {
    b.boxC(0.05, 0.84, 0.05, C.woodDark, tx + dx, top + 0.42, tz + dz, rx, 0, rz);
  }
  const aim = Math.atan2(tz - CASTLE[2], CASTLE[0] - tx);
  b.boxC(0.85, 0.15, 0.15, '#B8893A', tx, top + 0.92, tz, 0, aim, 0.2).boxC(0.2, 0.2, 0.2, '#8C6A2E', tx, top + 0.88, tz, 0, aim, 0.2);
  const [ex, ez] = [-5.5, -5.5];
  k.npc(ex, ez, Math.atan2(CASTLE[0] - ex, CASTLE[2] - ez), 'idle', false, { hat: 'sombrero-ala' }).root.position.y = top;
}
