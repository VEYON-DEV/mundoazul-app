import type { BlockBatch } from '../blocks';
import { C, type IslandLayout, type Kit } from '../kit';
import { digitalBackground } from './digital-background';
import { DG, learningPavilion, pot, scamDesk, talkSculpture, videoKiosk } from './digital-landmarks';
import { bellTower, cypress, marina, townHouse, upperTerrace } from './digital-town';

/*
 * Ciudad Digital: barrio peatonal de piedra clara y turquesa junto al mar, donde
 * los vecinos aprenden juntos a usar el celular. Sus tres lugares están donde
 * los ubica stations.ts: el pabellón de los Mensajes, el puesto para Evitar
 * estafas y el quiosco de Videollamadas. Alrededor, la plaza con su escultura y
 * su fuente, terrazas con flores, y al fondo el barrio que sube en capas hasta
 * el campanario y la dársena con su faro. Las veredas hacia cada estación y la
 * vista desde la entrada quedan despejadas.
 */

export function digital(k: Kit): IslandLayout {
  const { b } = k;
  k.base('#B4D58F', '#A6CB84');
  // Una isla dormida no enciende nada: lo que brilla va a la malla fija, en gris.
  const asleep = k.autoLevel() < 0;
  const lit: BlockBatch = asleep ? b : k.glow(0);
  paving(k, lit);

  // Lugares de aprendizaje (coordenadas de stations.ts) y la plaza.
  learningPavilion(k, lit, -1, -8.4);
  scamDesk(k, lit, -9.6, 0.2, 1.0);
  videoKiosk(k, lit, 10.6, -4.5);
  talkSculpture(k, lit, -4.6, -2.8, asleep);
  k.fountain(4.4, -2.6, 1.1, DG.stoneDark, DG.turq);

  // Barrio de la izquierda: casas con el frente hacia la plaza, de más altas (fondo) a más bajas.
  townHouse(k, -13.3, -8.3, 3.2, 3.4, 5.8, 'x', { wall: DG.wall2, roof: DG.terra, balcony: true, vines: true });
  townHouse(k, -13.3, -4.6, 3.8, 3.4, 4.6, 'x', { wall: DG.wall, shutter: DG.turq, awning: DG.azul });
  townHouse(k, -13.3, -0.5, 4.0, 3.4, 5.4, 'x', { wall: DG.wall3, roof: DG.terra2, shutter: DG.turq, vines: true });
  townHouse(k, -13.3, 3.5, 3.6, 3.4, 3.8, 'x', { wall: '#F6DCC4', roof: DG.terra, awning: DG.turq });
  townHouse(k, -13.2, 9.6, 3.4, 3.2, 3.4, 'x', { wall: DG.wall, roof: DG.terra2, vines: true });
  // Fondo: detrás del pabellón y sobre la terraza; el campanario marca el centro.
  townHouse(k, -4.4, -13.2, 3.2, 3.4, 4.8, 'z', { wall: DG.wall, roof: DG.terra, shutter: DG.turq, vines: true });
  townHouse(k, -0.8, -13.3, 3.6, 3.2, 6.4, 'z', { wall: DG.wall2, balcony: true });
  bellTower(k, 2.4, -13.2);
  upperTerrace(k, 3.6, 14.8, -9.6, -6.4, 1.1);
  townHouse(k, 5.6, -12.0, 3.4, 4.4, 5.2, 'z', { wall: DG.wall3, roof: DG.terra, base: 1.1, vines: true });
  townHouse(k, 9.2, -12.3, 3.4, 5.0, 6.8, 'z', { wall: DG.wall, shutter: DG.turq, balcony: true, base: 1.1 });
  townHouse(k, 12.9, -11.9, 3.6, 4.2, 5.0, 'z', { wall: '#F6DCC4', roof: DG.terra2, base: 1.1, awning: DG.orange });
  marina(k, lit, -15, -6.6, -15, -11.2, asleep);

  greenery(k);
  for (const [x, z] of [[-9.6, -3.8], [2.9, -4.6], [6.5, 4.2], [10.3, 4.4], [6.5, 10.6], [10.3, 9.2], [13.6, -3.4], [-10.2, 6.2], [-9.4, -10.4]] as const) k.lamp(x, z);

  // Vecinos: uno con su celular junto a la escultura, una pareja junto a la fuente y alguien leyendo.
  k.npc(-3.0, -4.4, 0.6, 'phone');
  k.bench(6.3, -2.4, -Math.PI / 2, 2);
  k.bench(-6.4, 4.9, 0, 1, 'read');
  k.bench(-11.0, -10.5, Math.PI, 0);
  k.bench(10.4, 7.0, -Math.PI / 2, 0);
  k.bench(13.9, 1.9, Math.PI / 2, 0);
  k.walker([[9.2, 9.4], [9.2, 4.6]], 0.6, 0.2, true);
  k.walker([[-7.6, -4.4], [-7.6, -9.6]], 0.5, 0.5, true, true);

  // Con la esfera: canteros (2), banderines a la entrada del callejón (3), estrella en el faro y más flores (4).
  k.flowerBed(-4.5, 6.6, 2.4, 0.9, 2);
  k.flowerBed(-1.0, 6.8, 2.4, 0.9, 2);
  k.flowerBed(2.2, 7.6, 1.6, 0.8, 2);
  k.bloom(2);
  k.bunting(-9.1, -4.9, -6.3, -4.9, 3, 2.8);
  k.bloom(4, 14);

  // Más allá del barrio, la otra orilla de la bahía (mallas propias: no cambia nada de lo cercano).
  digitalBackground(k, asleep);

  return {
    heart: [-1.6, 1.2, -4.4],
    insideDist: 26,
    route: [[8.4, 3.0], [2.8, 3.0]],
    orb: [-1.2, -0.6],
  };
}

/** Piso: plaza de piedra cálida, calle de entrada con azulejos, callejón al muelle y vetas de circuito. */
function paving(k: Kit, lit: BlockBatch) {
  const { b } = k;
  k.tiles(1.6, -0.2, 22.5, 9, DG.stone, DG.stone2, 1.5);
  k.tiles(8.4, 8.8, 3, 9, DG.stone2, DG.stone, 1.5);
  k.tiles(-0.5, -5.45, 6, 1.5, DG.stone2, DG.stone, 1.5);
  k.tiles(-7.9, -7.3, 2.6, 5.2, DG.stone2, DG.stone, 1.3);
  k.ground(-10.6, -10.4, 8.8, 1.0, DG.stone2);
  // Franjas de azulejo a los lados de las veredas que llevan a cada estación (sin llegar a su marca).
  for (const [x0, z0, x1, z1] of [[-1.0, 2.6, -7.4, 0.6], [1.8, 0.2, 0.4, -5.0], [6.4, 1.6, 11.0, -2.4]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const [ux, uz] = [(x1 - x0) / len, (z1 - z0) / len];
    const mid = (0.3 + len - 1.2) / 2;
    for (const side of [-0.85, 0.85]) b.box(0.16, 0.05, len - 1.5, DG.azul, x0 + ux * mid + uz * side, 0.004, z0 + uz * mid - ux * side, Math.atan2(ux, uz));
  }
  // Azulejos a los bordes de la calle de entrada y medallón donde espera tu personaje (todo a ras del piso).
  for (let i = 0, z = 4.6; z < 13.1; i++, z += 0.6) {
    for (const x of [7.05, 9.75]) b.box(0.26, 0.05, 0.26, i % 2 ? C.white : DG.azul, x, 0.005, z);
  }
  b.box(2.2, 0.05, 2.2, DG.azul, 2.8, 0.002, 3.0, Math.PI / 4).box(1.5, 0.05, 1.5, C.white, 2.8, 0.005, 3.0, Math.PI / 4).box(0.6, 0.05, 0.6, DG.turq, 2.8, 0.008, 3.0, Math.PI / 4);
  // Vetas cálidas, como pistas de un circuito, que nacen de la escultura; sus nodos brillan de noche.
  const lines = [
    [-3.15, -2.2, -2.4, -2.2], [-2.4, -2.2, -2.4, -3.4], [-2.4, -3.4, -1.4, -3.4],
    [-3.9, -4.25, -3.9, -4.55], [-3.9, -4.55, -2.2, -4.55],
    [-6.05, -3.4, -6.9, -3.4],
    [-5.2, -1.35, -5.2, -0.5], [-5.2, -0.5, -6.3, -0.5],
    [-4.0, -1.35, -4.0, -0.3],
  ] as const;
  for (const [x0, z0, x1, z1] of lines) b.box(Math.abs(x1 - x0) + 0.08, 0.05, Math.abs(z1 - z0) + 0.08, '#D9A441', (x0 + x1) / 2, 0.006, (z0 + z1) / 2);
  for (const [x, z] of [[-1.4, -3.4], [-2.2, -4.55], [-6.9, -3.4], [-6.3, -0.5], [-4.0, -0.3]] as const) lit.box(0.22, 0.05, 0.22, DG.warm, x, 0.008, z);
}

/** Jardines, maceteros y árboles: enmarcan las vistas sin tapar veredas ni estaciones. */
function greenery(k: Kit) {
  const { b } = k;
  // Jardineras al borde de la plaza y macetas junto a las estaciones.
  for (const x of [-2.6, 0.8]) {
    b.box(2.2, 0.5, 0.8, DG.stoneDark, x, 0, 5.0).box(2.0, 0.22, 0.6, DG.leaf, x, 0.5, 5.0);
    blooms(k, x, 5.0, 2.0, 0.72);
  }
  for (const [x, z, c] of [[-8.4, -3.2, DG.pink], [3.2, -5.4, C.white], [-5.4, -7.0, DG.pink], [13.2, -2.6, DG.orange], [-10.6, -8.9, C.white], [12.0, 4.6, DG.pink]] as const) pot(b, x, z, c);
  k.flowerBed(13.6, 0.6, 1.6, 0.9);
  // Jardinera larga frente al puesto de estafas y jardín con un perrito junto a la lectora.
  b.box(5.0, 0.55, 0.9, DG.stoneDark, -6.9, 0, 3.8).box(4.8, 0.2, 0.7, DG.leaf, -6.9, 0.55, 3.8);
  blooms(k, -6.9, 3.8, 4.8, 0.75);
  k.flowerBed(-8.4, 6.6, 1.8, 0.8);
  for (const [x, z, c] of [[-4.2, 8.2, DG.pink], [-9.2, 9.6, '#FCD34D'], [12.2, -0.6, C.white], [14.0, 4.4, DG.pink]] as const) k.bush(x, z, DG.leaf2, c);
  b.box(0.26, 0.2, 0.42, '#E8C38A', -5.4, 0.1, 5.4).box(0.2, 0.22, 0.2, '#E8C38A', -5.4, 0.3, 5.66).box(0.08, 0.1, 0.06, '#B98552', -5.48, 0.52, 5.66).box(0.08, 0.1, 0.06, '#B98552', -5.32, 0.52, 5.66);
  for (const [px, pz] of [[-5.5, 5.3], [-5.3, 5.3], [-5.5, 5.5], [-5.3, 5.5]] as const) b.box(0.06, 0.1, 0.06, '#E8C38A', px, 0, pz);
  // Baranda de piedra al borde del mar, a la derecha del quiosco.
  b.box(0.3, 0.5, 10.6, DG.stoneDark, 14.75, 0, -1.0).box(0.4, 0.08, 10.7, DG.stone, 14.75, 0.5, -1.0);
  for (let z = -6.0; z <= 4.2; z += 1.7) b.box(0.4, 0.75, 0.4, DG.stone2, 14.75, 0, z);
  // Árboles: olivo en la esquina de la plaza, frondosos al frente y cipreses que suben al fondo.
  b.box(1.1, 0.45, 1.1, DG.stoneDark, 11.9, 0, 3.4);
  k.tree(11.9, 3.4, 1.5, '#5E8C4A', '#7FA65E');
  for (const [x, z, h] of [[-3.4, 9.6, 1.9], [0.8, 11.0, 1.7], [-8.2, 8.0, 1.8], [-10.8, 12.8, 1.6], [12.8, 7.6, 1.8], [13.4, 11.8, 1.6]] as const) k.tree(x, z, h, DG.leaf, DG.leaf2);
  for (const [x, z, h] of [[-5.6, -9.6, 3.8], [14.1, -5.4, 4.2], [3.3, -10.9, 4.4], [-14.2, 6.4, 3.4]] as const) cypress(k, x, z, h);
  k.palm(-6.3, -10.6, 3.0);
  k.palm(-12.6, -10.5, 2.8);
  k.hedge(-6.0, 13.6, 5.0, 0.6, 0.6);
  k.hedge(-12.4, 14.2, 3.0, 0.6, 0.6);
  for (const [x, z] of [[-6.8, 11.2], [3.0, 13.6], [14.0, 14.0]] as const) k.bush(x, z);
}

/** Flores grandes y matas sobre una jardinera (a lo largo de x): se leen de lejos. */
function blooms(k: Kit, x: number, z: number, w: number, y: number) {
  const n = Math.floor(w / 0.42);
  for (let i = 0; i < n; i++) {
    const px = x - w / 2 + 0.21 + i * 0.42;
    const c = i % 3 === 1 ? C.white : i % 3 === 2 ? '#F06DB5' : DG.pink;
    k.b.box(0.36, 0.22, 0.36, i % 2 ? DG.leaf2 : DG.leaf, px, y, z + (i % 2 ? 0.12 : -0.12)).box(0.26, 0.2, 0.26, c, px, y + 0.18, z + (i % 2 ? -0.1 : 0.1));
  }
}
