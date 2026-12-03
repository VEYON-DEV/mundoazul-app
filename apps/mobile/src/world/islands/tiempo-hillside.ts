import { BlockBatch, seeded } from '../blocks';
import { FOLIAGE_MATERIAL, type Kit } from '../kit';
import { belfry, chapel } from './tiempo-background-chapel';
import { crest, cypress, olive, pine } from './tiempo-background-crest';
import { type Edge, lane, pergola, plot, stair, terrace } from './tiempo-background-ground';
import { type House, house } from './tiempo-background-houses';
import { choose, H, type Hill, Split } from './tiempo-background-kit';
import { T } from './tiempo-parts';

/*
 * El pueblo del cerro, al fondo de la Torre del Tiempo: terrazas con muros de
 * piedra en hiladas que suben hacia la esquina de atrás, unidas por escalinatas
 * y callejones; casas de alturas, tejados y siluetas distintas; huertos,
 * pérgola y olivos; la capilla con su campanario azul en la terraza alta y, en
 * la esquina, la peña con la ermita. Lo más alto y lejano va más claro.
 */

/**
 * Lo que el cerro de antes ponía en los lotes de la isla, el azar que tomaba y
 * sus luces: se conserva igual, para que la torre, la plaza y los jardines que
 * se arman después salgan idénticos (mismo tono por caja, mismo azar, mismos niveles).
 */
const ISLAND_BOXES = 188;
const ISLAND_LEAVES = 48;
const ISLAND_COLORS = 10;
const ISLAND_LIGHTS = 25;

/** Terrazas de abajo hacia arriba: altura, pasto y contorno visto desde la plaza. */
const LEVELS: readonly { y: number; grass: string; edge: Edge }[] = [
  { y: 0.8, grass: T.grass, edge: [[-15, -1.6], [-11.6, -1.6], [-11.6, -6.0], [-1.2, -6.0], [-1.2, -12.6], [15, -12.6]] },
  {
    y: 2.0,
    grass: H.grass2,
    edge: [[-15, -4.6], [-13.0, -4.6], [-13.0, -9.0], [-8.8, -9.0], [-8.8, -9.8], [-4.4, -9.8], [-4.4, -12.9], [-1.6, -12.9], [-1.6, -15]],
  },
  {
    y: 3.2,
    grass: H.grass,
    edge: [[-15, -7.4], [-13.8, -7.4], [-13.8, -10.6], [-10.4, -10.6], [-10.4, -11.6], [-6.8, -11.6], [-6.8, -13.4], [-4.6, -13.4], [-4.6, -15]],
  },
  { y: 4.4, grass: H.grass2, edge: [[-15, -11.0], [-12.6, -11.0], [-12.6, -13.2], [-9.6, -13.2], [-9.6, -15]] },
];

type Plan = Omit<House, 'y' | 'wall' | 'tile'> & { level: number };

/** Casas del cerro; las primeras diez toman sus colores del azar de la isla, como las casitas de antes. */
const HOUSES: readonly Plan[] = [
  // Primera fila, sobre el muro bajo: balcón y escalera por el costado; casa-torre con logia junto a la pérgola.
  { x: -7.5, z: -8.7, level: 0, w: 2.4, d: 2.0, floors: 2, roof: 'dos', balcony: true, stair: true, chimney: true, door: -1 },
  { x: -2.5, z: -10.4, level: 0, w: 2.0, d: 1.8, floors: 3, roof: 'cuatro', loggia: true, door: -1 },
  // Segunda terraza: casa alta con balcón detrás de la torre-casa, otra junto a la escalinata.
  { x: -3.0, z: -14.1, level: 1, w: 2.4, d: 1.7, floors: 2, roof: 'dos', balcony: true, chimney: true, door: 1 },
  { x: -5.6, z: -12.2, level: 1, w: 2.0, d: 2.0, floors: 2, roof: 'dos', chimney: true, door: 1 },
  // Tercera terraza, junto a la capilla.
  { x: -11.5, z: -11.95, level: 2, w: 2.0, d: 1.7, floors: 2, roof: 'dos', chimney: true, door: 1 },
  // Detrás de la torre del reloj, por el callejón del fondo.
  { x: 3.6, z: -14.25, level: 0, w: 2.8, d: 1.4, floors: 2, roof: 'dos', balcony: true, chimney: true, door: -1 },
  { x: 0.2, z: -14.25, level: 0, w: 2.2, d: 1.4, floors: 1, roof: 'una', door: 1 },
  { x: -9.7, z: -10.4, level: 1, w: 1.4, d: 1.8, floors: 2, roof: 'una', door: 1 },
  { x: -10.8, z: -14.25, level: 3, w: 2.0, d: 1.4, floors: 1, roof: 'dos', chimney: true, door: 1 },
  { x: -10.2, z: -7.9, level: 0, w: 2.4, d: 1.9, floors: 2, roof: 'dos', chimney: true, door: -1 },
  // Las que quedan a los costados (se ven al recorrer la isla).
  { x: 7.6, z: -14.25, level: 0, w: 2.2, d: 1.4, floors: 2, roof: 'cuatro', door: 1 },
  { x: 11.2, z: -14.25, level: 0, w: 2.4, d: 1.4, floors: 1, roof: 'dos', chimney: true, door: -1 },
  { x: -14.15, z: -6.4, level: 1, w: 2.0, d: 1.6, floors: 1, roof: 'una', side: true, door: 1 },
];

export function hillTown(k: Kit) {
  const levels = Array.from({ length: ISLAND_LIGHTS }, () => k.autoLevel());
  const colors = Array.from({ length: ISLAND_COLORS }, () => [k.pick(H.walls), k.pick(H.roofs)] as const);
  // Lo que pasa del cupo de la isla va a lotes propios, sin sombra sobre lo de adelante; gris si la isla duerme.
  const grey = levels[0]! < 0 ? 0.55 : 0;
  const own = new BlockBatch({ jitter: 0.06, seed: 541, skipBottom: true, grey });
  const leaves = new BlockBatch({ jitter: 0.1, seed: 547, grey });
  let lights = 0;
  const hill: Hill = {
    b: new Split(k.b, ISLAND_BOXES, own),
    fol: new Split(k.fol, ISLAND_LEAVES, leaves),
    rand: seeded(523),
    lit(w, h, d, x, y, z) {
      hill.b.box(w, h, d, H.glass, x, y, z);
      const level = levels[lights++ % levels.length]!;
      if (level >= 0) k.glow(level).box(w + 0.03, h + 0.03, d + 0.03, T.window, x, y - 0.015, z);
    },
  };

  LEVELS.forEach((l, i) => terrace(hill, i ? LEVELS[i - 1]!.y : 0, l.y, l.edge, l.grass));
  // Escalinatas: de la plaza a la primera terraza, de ahí a la segunda, a la capilla y bajando por el costado.
  stair(hill, -4.95, -6.0, 0, 0.8);
  stair(hill, -4.9, -9.8, 0.8, 2.0);
  stair(hill, -8.1, -11.6, 2.0, 3.2, 'z', 1.2);
  stair(hill, -4.4, -12.4, 0.8, 2.0, 'x');
  stair(hill, 10.2, -12.6, 0, 0.8);
  // Callejones de lajas que unen las puertas de cada terraza.
  lane(hill, 'x', -8.6, -1.8, -6.7, 0.8, 0.7);
  lane(hill, 'x', -0.9, 12.8, -13.25, 0.8, 0.6);
  lane(hill, 'x', -6.6, -4.5, -10.4, 2.0, 0.7);
  // Huertos y la pérgola de la casa-torre.
  plot(hill, -2.9, -7.75, 0.8, 2.0, 1.3, 'lavanda');
  plot(hill, -11.2, -9.85, 2.0, 1.2, 0.9, 'huerta');
  pergola(hill, -2.3, -8.95, 0.8, 1.6, 1.0);

  HOUSES.forEach(({ level, ...plan }, i) => {
    const [wall, tile] = colors[i] ?? [choose(hill, H.walls), choose(hill, H.roofs)];
    house(hill, { ...plan, y: LEVELS[level]!.y, wall, tile });
  });
  chapel(hill, -8.1, -13.25, 3.2);
  belfry(hill, -5.65, -14.25, 3.2);
  crest(hill);

  // Cipreses de talles distintos (los tres de abajo, junto a la torre y el canal, siguen donde estaban), olivos.
  for (const [x, z, y, h, slim] of [
    [0.8, -8.4, 0, 3.4, 1], [0.9, -11.0, 0, 3.0, 0.85], [11.0, -9.6, 0, 3.2, 1], [-1.55, -6.55, 0.8, 3.2, 0.9],
    [1.75, -14.3, 0.8, 3.0, 0.8], [9.35, -14.2, 0.8, 2.8, 1], [-9.6, -12.0, 3.2, 2.6, 0.8], [-6.95, -10.95, 2.0, 3.0, 0.8],
    [-4.7, -10.9, 2.0, 2.4, 0.75],
  ] as const) {
    cypress(hill, x, z, y, h, slim);
  }
  olive(hill, -3.65, -8.9, 0.8);
  olive(hill, -12.5, -9.8, 2.0, 0.9);
  olive(hill, 6.0, -13.9, 0.8, 0.9);
  pine(hill, -13.4, -3.2, 0.8, 0.95, 0.1);

  k.add(own.build({ castShadow: false }));
  if (!leaves.isEmpty) k.add(leaves.build({ castShadow: false, material: FOLIAGE_MATERIAL }));
}
