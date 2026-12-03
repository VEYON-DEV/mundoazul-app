import { C, type IslandLayout, type Kit, place, type Pt } from '../kit';
import { hillTown } from './tiempo-hillside';
import { BLOOMS, planter, T } from './tiempo-parts';
import { birthdayTree, calendarHome, reminderNook } from './tiempo-places';
import { tiempoSundial, tiempoTower } from './tiempo-tower';

/*
 * Torre del Tiempo: un pueblito de cerro con jardines para las rutinas del
 * día. Una vereda ancha de arenisca sube desde el portal hasta la plaza; de ahí
 * salen el camino a los Recordatorios (con la torre del reloj alzándose a su
 * lado y el reloj de sol al frente) y el camino a la casita de "Mi día", con su
 * calendario de fichas y el árbol de los cumpleaños. Un canal de agua baja por
 * la derecha con su rueda de molino, y detrás sube el pueblo en terrazas.
 *
 * Las marcas y caminos de las estaciones están en stations.ts: aquí se arma lo
 * que representan, sin tapar el paso.
 */

/** Juntas de las veredas (se ven entre las lajas). */
const JOINT = '#CDB48A';
/** Final de la ruta de entrada: de ahí salen los caminos de las estaciones. */
const HUB: Pt = [2.4, 3.8];
/** Senda de lajas hacia la esquina del frente; queda despejada (es el fondo del editor de tu personaje). */
const GARDEN_DIR: Pt = [-0.8262, 0.5634];
/** Canal de agua: eje x y desde dónde nace (al pie de la terraza del fondo). */
const CANAL_X = 12.8;
const CANAL_FROM = -12.6;

/** Punto a `t` metros de la plaza por la senda, corrido `s` metros hacia el frente. */
const gardenPoint = (t: number, s = 0): Pt => [HUB[0] + GARDEN_DIR[0] * t + GARDEN_DIR[1] * s, HUB[1] + GARDEN_DIR[1] * t - GARDEN_DIR[0] * s];
const GARDEN_TURN = Math.atan2(GARDEN_DIR[0], GARDEN_DIR[1]);

export function tiempo(k: Kit): IslandLayout {
  k.base(T.grass, T.grassPatch);
  // Luces que van siempre encendidas (faroles del árbol, ventana de la casita, esferas del reloj), salvo con la isla dormida.
  const warm = k.autoLevel() < 0 ? -1 : 0;

  walkways(k);
  waterCanal(k, warm);
  hillTown(k);
  tiempoTower(k, 3.3, -8.7, warm);
  reminderNook(k, 7.6, -9.6, warm);
  tiempoSundial(k, 10.0, -5.3);
  calendarHome(k, -8.5, 3.0, warm);
  birthdayTree(k, -5.0, 1.6, warm);
  gardens(k);

  // Vecinos: una jardinera en la terraza, alguien que mira la hora, un abuelo junto al canal.
  k.npc(-5.0, -6.5, 0.4, 'garden').root.position.y = 0.8;
  k.npc(2.0, -4.9, 2.82, 'idle', false);
  k.bench(10.4, -1.2, 0.6, 1);
  k.bench(1.0, -6.2, 2.4, 1);
  k.npc(-9.35, 9.6, -0.8, 'garden', true, { topColor: '#B98BD6' });
  k.walker([[1.0, 4.9], [-5.8, 4.9]], 0.5, 0.2, false, false, { hand: 'canasta' });
  k.walker([[7.8, 11.4], [3.4, 5.2]], 0.45, 0.6, true, true);
  k.walker([[3.0, 1.8], [3.0, -5.4], [4.0, -5.4], [4.0, 1.8]], 0.5, 0.1, true);

  // Con la esfera: canteros (2), banderines frente a la casita (3), más flores y la corona de la torre (4).
  k.flowerBed(-1.6, -4.6, 2.2, 0.8, 2);
  k.flowerBed(9.4, 1.2, 0.8, 2.2, 2);
  k.bloom(2);
  k.bunting(-13.6, 6.4, -9.4, 6.4);
  k.bloom(4, 16);

  return {
    heart: [3.4, 1.4, -4.0],
    insideDist: 28,
    route: [[5.4, 8.0], HUB],
    orb: [0.6, -2.4],
  };
}

/** Franja de lajas (girada `r`) sobre su junta: la vereda se lee como piedra puesta a mano. */
function paved(k: Kit, x: number, z: number, w: number, len: number, r: number) {
  const at = place(x, z, r);
  k.b.box(w, 0.05, len, JOINT, x, 0, z, r);
  const cols = Math.round(w / 1.0);
  const rows = Math.round(len / 0.95);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const [px, pz] = at(-w / 2 + (j + 0.5) * (w / cols), -len / 2 + (i + 0.5) * (len / rows));
      k.b.box(w / cols - 0.1, 0.055, len / rows - 0.1, (i + j) % 2 ? T.paver : T.paver2, px, 0, pz, r);
    }
  }
}

function walkways(k: Kit) {
  const { b } = k;
  // Vereda de entrada: del portal a la plaza, en diagonal, con bordillos bajos.
  const r = Math.atan2(6, 8.4);
  paved(k, 5.4, 8.0, 2.4, 10.8, r);
  const at = place(5.4, 8.0, r);
  for (const lx of [-1.27, 1.27]) {
    // Terminan antes del portal: ahí te espera tu personaje.
    const [cx, cz] = at(lx, -1.0);
    b.box(0.16, 0.12, 8.8, T.sandShade, cx, 0, cz, r);
  }
  // Plaza octogonal donde se cruzan los caminos, con una rosa de los vientos.
  [0, Math.PI / 4].forEach((spin, i) => {
    // El cuadrado girado sube medio escalón (cada color sube 6 mm): ningún color queda en el plano del siguiente.
    const e = i * 0.003;
    b.box(4.6, 0.06 + e, 4.6, T.sand, 2.4, 0, 3.6, spin);
    b.box(2.4, 0.066 + e, 2.4, T.indigo, 2.4, 0, 3.6, spin);
    b.box(2.0, 0.072 + e, 2.0, T.cream, 2.4, 0, 3.6, spin);
    b.box(1.5, 0.078 + e, 0.16, T.gold, 2.4, 0, 3.6, spin).box(0.16, 0.078 + e, 1.5, T.gold, 2.4, 0, 3.6, spin);
  });
  // Camino a "Mi día", camino a la torre y camino a los Recordatorios.
  k.tiles(-2.6, 4.5, 8, 2, T.paver, T.paver2);
  k.tiles(3.4, -2.9, 2, 8, T.paver, T.paver2);
  paved(k, 6.1, -2.5, 2.0, 10.25, Math.atan2(-0.99, 10.2));
  // Senda de lajas sueltas hacia la esquina de la lavanda.
  for (let t = 4.6; t < 17; t += 1.0) {
    const [x, z] = gardenPoint(t, (k.rand() - 0.5) * 0.24);
    b.box(0.78, 0.05, 0.56, t % 2 < 1 ? T.paver : T.paver2, x, 0, z, GARDEN_TURN);
  }
}

/**
 * Canal de agua tranquila: nace de un caño en el muro de la terraza del fondo,
 * baja por la derecha entre bordillos de piedra, mueve una rueda de molino,
 * pasa bajo un puentecito y cae por el borde de la isla. Los brillos del agua
 * se encienden un poco de noche.
 */
function waterCanal(k: Kit, warm: number) {
  const { b } = k;
  const len = 15 - CANAL_FROM;
  const cz = (15 + CANAL_FROM) / 2;
  b.box(0.8, 0.045, len, T.water, CANAL_X, 0, cz);
  for (const s of [-1, 1]) b.box(0.25, 0.22, len, T.sandShade, CANAL_X + s * 0.525, 0, cz).box(0.29, 0.04, len, T.sand, CANAL_X + s * 0.525, 0.22, cz);
  for (let i = 0; i < 9; i++) {
    const z = CANAL_FROM + 1.6 + i * 3.0;
    const gx = CANAL_X + (i % 2 ? 0.2 : -0.2);
    if (warm >= 0) k.glow(warm).box(0.12, 0.012, 1.2, T.waterLight, gx, 0.045, z);
    else b.box(0.12, 0.012, 1.2, T.waterLight, gx, 0.045, z);
  }
  // Caño en el muro del fondo y chorro que cae al canal.
  b.box(0.5, 0.16, 0.42, T.sandShade, CANAL_X, 0.52, CANAL_FROM + 0.1).box(0.36, 0.52, 0.06, T.waterLight, CANAL_X, 0.02, CANAL_FROM + 0.3);
  // Cascada por el acantilado del frente.
  b.box(0.8, 2.95, 0.08, T.waterLight, CANAL_X, -2.95, 15.06).box(1.3, 0.12, 0.6, '#E6F7FF', CANAL_X, -2.97, 15.35);

  // Puentecito de madera en arco.
  for (const [dx, y, w] of [[-0.62, 0.2, 0.5], [0, 0.3, 0.8], [0.62, 0.2, 0.5]] as const) b.box(w, 0.1, 0.9, C.wood, CANAL_X + dx, y, -1.4);
  for (const s of [-1, 1]) {
    b.box(1.6, 0.06, 0.06, C.woodDark, CANAL_X, 0.72, -1.4 + s * 0.42);
    for (const dx of [-0.7, 0.7]) b.box(0.07, 0.48, 0.07, C.woodDark, CANAL_X + dx, 0.28, -1.4 + s * 0.42);
  }

  // Rueda de molino (quieta) y su molinito en la otra orilla.
  const wz = -3.9;
  const wy = 0.95;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.boxC(0.36, 0.1, 0.68, C.wood, CANAL_X, wy + Math.sin(a) * 0.85, wz + Math.cos(a) * 0.85, -(a + Math.PI / 2), 0, 0);
    b.boxC(0.36, 0.3, 0.05, C.woodDark, CANAL_X, wy + Math.sin(a) * 0.97, wz + Math.cos(a) * 0.97, Math.PI / 2 - a, 0, 0);
    if (i < 4) b.boxC(0.08, 1.6, 0.08, C.woodDark, CANAL_X, wy, wz, Math.PI / 2 - a, 0, 0);
  }
  b.box(0.42, 0.24, 0.24, C.metal, CANAL_X, wy - 0.12, wz).box(1.3, 0.12, 0.12, C.woodDark, CANAL_X + 0.75, wy - 0.06, wz);
  b.box(0.6, 0.05, 0.4, '#E6F7FF', CANAL_X, 0.04, wz + 0.55);
  const mx = 14.2;
  b.box(1.3, 0.3, 1.6, T.sandShade, mx, 0, wz).box(1.2, 1.5, 1.5, T.sand, mx, 0.3, wz);
  b.box(1.6, 0.14, 1.9, T.terracotta2, mx, 1.8, wz).box(1.3, 0.3, 1.5, T.terracotta, mx, 1.94, wz).box(0.9, 0.26, 1.0, T.terracotta2, mx, 2.24, wz);
  b.box(0.5, 0.9, 0.06, C.woodDark, mx + 0.2, 0.3, wz + 0.77);
  k.light(0.06, 0.4, 0.4, mx + 0.62, 1.0, wz - 0.2, k.autoLevel(), T.window, '#A9C7E8');
}

/** Jardines: lavanda a los lados de la senda, olivos, maceteros junto a las veredas, faroles y matas. */
function gardens(k: Kit) {
  const { b } = k;
  // Hileras de lavanda paralelas a la senda (a un lado y otro, sin pisarla).
  for (const [s, t0, t1] of [[-1.3, 6, 16], [1.3, 6, 16], [-2.3, 9, 16], [2.3, 6, 14]] as const) {
    const [x, z] = gardenPoint((t0 + t1) / 2, s);
    b.box(0.62, 0.2, t1 - t0, '#6E9E5A', x, 0, z, GARDEN_TURN).box(0.5, 0.2, t1 - t0 - 0.2, Math.abs(s) > 2 ? T.violet : T.lavender, x, 0.2, z, GARDEN_TURN);
  }
  for (const [x, z, h] of [[-2.2, 11.4, 1.9], [-5.0, 13.4, 2.1], [-12.6, 8.4, 2.0], [10.8, 7.6, 2.0], [14.0, 6.0, 1.8], [14.1, 11.8, 2.2], [-13.6, -0.2, 1.8]] as const) {
    k.tree(x, z, h, '#6E9E4E', '#8DB868');
  }
  for (const [x, z] of [[0.3, 1.5], [5.2, 4.3], [8.0, 0.6], [8.1, -2.4], [-6.2, 6.4], [9.6, 4.0]] as const) planter(k, x, z);
  for (const [x, z] of [[7.96, 8.83], [3.03, 7.43], [4.8, -2.0], [7.9, -3.4], [-2.6, 3.1], [-5.0, 5.9], [9.4, -8.0]] as const) k.lamp(x, z);
  for (const [x, z] of [[0.6, -10.4], [5.6, -11.9], [11.6, 3.2], [-0.4, -6.6], [13.9, -8.6]] as const) {
    k.bush(x, z, '#5FA845', k.pick(BLOOMS));
  }
  for (let i = 0; i < 14; i++) k.flower(b, k.rnd(8.6, 11.6), k.rnd(2.6, 9.6));
}
