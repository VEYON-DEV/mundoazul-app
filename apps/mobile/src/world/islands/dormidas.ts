import { C, type IslandLayout, type Kit } from '../kit';
import { vinculosBackground } from './vinculos-background';
import { flankHouses, LEVEL, slopes } from './vinculos-barrio';
import { cat, cushionBench, entryArch, fountain, musicCorner, photoPavilion, roundTable, shadeTree } from './vinculos-escenas';
import { bougainvillea, garland, Plaza, paving, pot, V } from './vinculos-plaza';

/*
 * Islas que el servidor aún no abre. Mientras duermen, el kit las pinta
 * grisáceas, bajo nubes y sin gente; su lugar principal ya está armado para
 * cuando se abran. La Plaza de los Vínculos ya tiene su escena completa.
 */

const SLEEPING: IslandLayout = {
  heart: [0, 0.8, -2],
  insideDist: 30,
  route: [[8.4, 4]],
  orb: [8.4, 5.6],
};

/**
 * Plaza de los Vínculos: se entra por un arco de buganvillas a una plaza de
 * piedra cálida donde tu personaje se encuentra con una vecina. Escalinatas
 * suben a la mesa de Conversar bajo un árbol, a la glorieta de fotos de Mi
 * familia y al rincón del músico; la fuente de los Encuentros queda abajo y
 * un barrio en terrazas con campanario cierra el fondo.
 */
export function vinculos(k: Kit): IslandLayout {
  k.base('#7CC867', '#6DBB59');
  const p = new Plaza(k, -1.0, -1.2);
  const { lit } = p;
  const { plaza, music } = LEVEL;

  // Suelos: el camino del portal y la plaza de abajo (las únicas partes que se caminan).
  paving(p, -0.8, 1.2, 10.6, 16.6, 0);
  paving(p, -5, 5, 1.6, 10.6, 0);
  slopes(p, lit);
  // Las baldosas bajo la copa del árbol (centro en u -4.1, v -2.1) van más oscuras: sombra suave.
  paving(p, -6, 6, -5.6, 1.4, plaza, (u, v) => Math.hypot((u + 4.1) / 3.2, (v + 2.1) / 2.6) < 1);
  paving(p, -3, 3, -8.6, -5.6, music);

  // Entrada: arco, macetas, dos bancas, jardinera de buganvillas y pétalos caídos (fuera del camino).
  entryArch(p, 11.4, lit);
  for (const [u, v, c] of [[-2.8, 10.7, V.boug[0]], [2.8, 10.9, C.white], [4.6, 6.9, V.boug[2]], [-4.6, 2.2, V.boug[1]]] as const) pot(p, u, v, 0, c);
  cushionBench(p, 3.4, 9.4, [-0.6, 0.8]);
  const [bx, bz] = p.pt(-3.4, 8.9);
  k.bench(bx, bz, p.face(1, 0.35), p.awake ? 2 : 0);
  p.box(0.8, 0.45, 6.2, V.stoneDark, -5.5, 0, 6.6).box(0.6, 0.06, 6.0, C.soil, -5.5, 0.45, 6.6);
  for (const v of [4.2, 5.8, 7.4, 9.0]) bougainvillea(p, -5.5, 0.45, v, 0.9);
  for (let i = 0; i < 14; i++) p.box(0.1, 0.012, 0.08, V.boug[i % 4]!, k.rnd(-3, 3), 0.05, k.rnd(7.4, 10.4), k.rnd(0, 3));

  // Encuentros: la fuente, con un vecino sentado en su borde y otra que llega a saludarlo.
  fountain(p, 3.3, 4.6, lit);
  p.npc(2.75, 5.94, 0.4, [-0.38, 0.92], 'sit', true);
  p.npc(4.7, 5.9, 0, [-1, -0.05], 'talk', false);
  // Tu personaje llega hasta aquí y lo recibe una vecina.
  p.npc(1.3, 7.25, 0, [-0.6, 0.85], 'talk', true, { hand: 'bolso' });

  // Conversar, Mi familia y el músico, unidos por guirnaldas de foquitos.
  shadeTree(p, -4.3, -2.4, plaza, lit);
  roundTable(p, -2.3, -0.5, plaza);
  cat(p, -1.5, 1.6, plaza);
  photoPavilion(p, 3.9, -2.4, plaza, lit);
  musicCorner(p, 0.7, -7.0, music, lit);
  garland(p, [-2.05, 3.5, -1.2], [2.25, 3.62, -1.15], lit);
  garland(p, [-2.4, 3.7, -3.4], [-1.3, 3.6, -8.6], lit, 0.35);
  garland(p, [2.25, 3.62, -3.65], [1.3, 3.6, -8.6], lit, 0.35);

  // Vecino con bastón que pasea detrás de la fuente.
  if (p.awake) k.walker([p.pt(2.6, 2.2), p.pt(5.4, 2.2)], 0.35, 0.3, true, true);

  // Casas y jardines a los costados (se ven al girar la cámara y desde lejos).
  flankHouses(p, lit);
  for (const [x, z, h] of [[-12.5, 9.5, 2.2], [-9.5, 12.2, 2.0], [-13.0, 2.0, 2.1], [12.5, 1.5, 2.2], [12.8, -6.0, 2.0], [9.0, -12.5, 2.1], [4.0, -13.0, 1.9]] as const) {
    k.tree(x, z, h, V.leaf[0], V.leaf[1]);
  }
  for (const [x, z] of [[-10.5, 6.5], [-3.0, 12.5], [11.0, -2.5], [13.0, 6.0]] as const) k.bush(x, z, '#4FA84A', V.boug[1]);
  k.flowerBed(-12.5, 6.5, 2.4, 1.0);
  k.flowerBed(10.4, -9.0, 2.2, 1.0);
  k.bloom(2);
  // Lejanía tras el mirador: puente, barrio en la otra orilla y monte (mallas y azar propios).
  vinculosBackground(p);

  const [hx, hz] = p.pt(0, -1.4);
  return {
    heart: [hx, 0.8, hz],
    insideDist: 24,
    route: [p.pt(0.2, 7.8)],
    orb: p.pt(-3.1, 4.6),
  };
}

/** Camino de la Autonomía: casita con huerto, camino de piedras, letrero y una llave gigante. */
export function autonomia(k: Kit): IslandLayout {
  const { b } = k;
  k.base('#8FCF86', '#82C27A');
  k.house(-5, -6.5, 4.2, 3.2, C.cream, '#C2461F');
  b.box(0.45, 1.1, 0.45, '#9A5B2E', -3.8, 2.3, -7.2);
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    b.box(0.9, 0.06, 0.7, '#D8CDB8', 8.4 - t * 13.4 + Math.sin(t * 6) * 1.2, 0, 9 - t * 13.2);
  }
  b.box(0.15, 2.0, 0.15, C.woodDark, 1.5, 0, 1.5);
  for (const [y, r] of [[1.6, 0.3], [1.15, -0.4]] as const) b.box(1.2, 0.3, 0.06, '#F2B233', 1.9, y, 1.5, r);
  k.pixels(['.YYY.......', 'Y...YYYYYYY', 'Y...Y..Y.Y.', '.YYY.......'], { Y: '#FCD34D' }, 6, 1.2, -2.5, 0.35, -0.5, undefined, 0.35);
  b.box(4.2, 1.2, 0.8, C.stone, 6, 0, -2.5, -0.5);
  k.stall(-9.5, 4.5, k.color, ['#F59E0B', '#2E9E5B', '#E5484D'], 0, 0);
  k.flowerBed(-8.5, -3.5, 3.0, 1.0);
  for (const [x, z] of [[-13, -11], [-12.6, 9.5], [-2.5, 12], [12.6, 7], [12.8, -8], [3, -12.4], [-0.5, -12.6]] as const) k.tree(x, z, 2.0);
  return SLEEPING;
}
