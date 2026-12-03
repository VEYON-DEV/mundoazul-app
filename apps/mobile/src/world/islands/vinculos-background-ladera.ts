import type { Fondo } from './vinculos-background';
import { type Casa, casa, ROOFS, STONE, WALLS } from './vinculos-background-casas';
import { cypress, olive, pine, shrub } from './vinculos-background-monte';
import { bridge, chapel, plazuela, steps, streetLamp } from './vinculos-background-plazuela';

/*
 * La ladera de la otra orilla: terrazas con muros de contención que suben
 * desde las rocas del agua, unidas por escalinatas y callejones. En cada
 * terraza, la franja de adelante es la calle y las casas se apoyan contra el
 * muro de la siguiente. Al centro aterriza el puente y se abre la plazuela; a
 * la izquierda, la capilla sobre olivares; a la derecha, el barrio más alto
 * con su casa torre y pinos piñoneros arriba.
 */

type Kind = 'roca' | 'calle' | 'plaza' | 'olivar' | 'huerto';
/** Terraza: [u0, u1, frente (v), fondo, alto, tipo]. */
type Terrace = readonly [number, number, number, number, number, Kind];

const TERRACES: readonly Terrace[] = [
  // Rocas a la orilla del agua.
  [-24, -11, -27, 3.5, 0.6, 'roca'], [-11, -3.5, -25, 3, 1.0, 'roca'], [-3.5, 3.5, -24, 3, 1.6, 'roca'], [3.5, 11, -22.5, 3.5, 2.0, 'roca'], [11, 22, -21.5, 4.5, 2.6, 'roca'],
  // Primera calle: donde llega el puente.
  [-24, -11, -30.5, 3.5, 1.8, 'olivar'], [-11, -3.5, -28, 3.5, 2.6, 'calle'], [-3.5, 3.5, -27, 3.5, 3.3, 'calle'], [3.5, 11, -26, 4.2, 3.7, 'calle'], [11, 22, -26, 4.5, 4.5, 'calle'],
  // Segunda: la plazuela al centro.
  [-24, -11, -34, 4, 3.2, 'olivar'], [-11, -5.5, -31.5, 4.5, 4.3, 'calle'], [-5.5, 2.5, -30.5, 6.5, 5.3, 'plaza'], [2.5, 9, -30.2, 4.2, 5.9, 'calle'], [9, 22, -30.5, 4.5, 6.7, 'calle'],
  // Tercera: la capilla a la izquierda, la casa torre a la derecha.
  [-24, -11, -38, 5, 5.0, 'roca'], [-11, -3, -36, 5, 6.6, 'calle'], [-3, 5.5, -37, 4, 7.6, 'calle'], [5.5, 22, -35, 5, 8.6, 'calle'],
  // Arriba: huertos, pinos y las últimas casas.
  [-24, -10, -43, 6, 6.6, 'huerto'], [-10, -2, -41, 4.5, 8.4, 'huerto'], [-2, 7, -41, 4.5, 9.4, 'calle'], [7, 22, -40, 5.5, 10.6, 'huerto'],
];

const WALL: Record<Kind, string> = { roca: '#A08C76', calle: '#CDAF86', plaza: '#CDAF86', olivar: '#B89670', huerto: '#B89670' };
const TOP: Record<Kind, string> = { roca: '#8E9A6A', calle: '#DCC29A', plaza: '#E2C79C', olivar: '#B4B077', huerto: '#79B158' };

/** Casas, de abajo hacia arriba. `y` es el alto de la terraza donde se apoyan. */
const HOUSES: readonly Casa[] = [
  { u: -9.6, v: -30.3, y: 2.6, w: 2.6, d: 2.2, floors: 2, roof: 'hip', wall: WALLS[1], turn: -0.25, balcony: true },
  { u: -6.5, v: -30.1, y: 2.6, w: 2.2, d: 2.4, floors: 1, roof: 'flat', wall: WALLS[4], turn: -0.1, vine: true },
  { u: 4.9, v: -28.7, y: 3.7, w: 2.4, d: 2.4, floors: 2, roof: 'gable', wall: WALLS[2], turn: -0.15, balcony: true, vine: true },
  { u: 8.8, v: -28.5, y: 3.7, w: 2.6, d: 2.6, floors: 2, roof: 'flat', wall: WALLS[0], turn: -0.3 },
  { u: -9.7, v: -34.4, y: 4.3, w: 2.4, d: 2.6, floors: 2, roof: 'gable', wall: WALLS[6], turn: -0.2, chimney: true },
  { u: -1.8, v: -35.6, y: 5.3, w: 5.2, d: 2.4, floors: 2, roof: 'gable', wall: WALLS[5], arcade: true, balcony: true, roofColor: ROOFS[1] },
  { u: 4.6, v: -32.9, y: 5.9, w: 2.4, d: 2.4, floors: 2, roof: 'front', wall: WALLS[3], turn: -0.2 },
  { u: 7.5, v: -32.7, y: 5.9, w: 2.6, d: 2.6, floors: 2, roof: 'hip', wall: WALLS[4], balcony: true, turn: -0.1 },
  { u: 10.7, v: -33.1, y: 6.7, w: 2.6, d: 2.4, floors: 2, roof: 'flat', wall: WALLS[2], turn: -0.35, vine: true },
  { u: 13.6, v: -33.3, y: 6.7, w: 2.6, d: 2.4, floors: 1, roof: 'gable', wall: WALLS[0] },
  { u: -10.2, v: -38.9, y: 6.6, w: 2.0, d: 2.2, floors: 3, roof: 'hip', wall: WALLS[1], loggia: true, turn: -0.2 },
  { u: -0.2, v: -39.0, y: 7.6, w: 2.4, d: 2.4, floors: 2, roof: 'hip', wall: WALLS[2], turn: -0.15, chimney: true },
  { u: 2.4, v: -39.2, y: 7.6, w: 2.4, d: 2.6, floors: 2, roof: 'flat', wall: WALLS[4] },
  { u: 4.6, v: -38.8, y: 7.6, w: 1.6, d: 2.2, floors: 1, roof: 'gable', wall: WALLS[6] },
  { u: 7.5, v: -37.5, y: 8.6, w: 2.4, d: 2.6, floors: 3, roof: 'hip', wall: WALLS[1], loggia: true, turn: -0.3, roofColor: ROOFS[0] },
  { u: 10.5, v: -37.3, y: 8.6, w: 3.0, d: 2.4, floors: 2, roof: 'gable', wall: WALLS[3], balcony: true, turn: -0.15 },
  { u: 14.4, v: -37.6, y: 8.6, w: 2.4, d: 2.4, floors: 2, roof: 'front', wall: WALLS[5] },
  { u: -6.0, v: -43.0, y: 8.4, w: 3.2, d: 2.6, floors: 2, roof: 'flat', wall: WALLS[0], turn: -0.2 },
  { u: 0.4, v: -43.4, y: 9.4, w: 2.8, d: 2.4, floors: 2, roof: 'gable', wall: WALLS[0], turn: -0.1 },
  { u: 3.4, v: -43.2, y: 9.4, w: 2.2, d: 2.4, floors: 1, roof: 'hip', wall: WALLS[3] },
  { u: 5.6, v: -43.6, y: 9.4, w: 1.8, d: 2.2, floors: 2, roof: 'front', wall: WALLS[1] },
  { u: 10.4, v: -42.6, y: 10.6, w: 3.0, d: 2.6, floors: 2, roof: 'hip', wall: WALLS[0], balcony: true, turn: -0.2 },
];

/** Escalinatas entre terrazas: [u, frente del muro (v), desde, hasta, ancho]. */
const STAIRS: readonly (readonly [number, number, number, number, number])[] = [
  [-0.4, -30.5, 3.3, 5.3, 1.6], [-5.0, -31.5, 2.6, 4.3, 1.0], [6.8, -30.2, 3.7, 5.9, 1.0], [-6.9, -36.0, 4.3, 6.6, 1.6],
  [-2.4, -41.0, 7.6, 9.4, 1.0], [12.6, -40.0, 8.6, 10.6, 1.0], [5.6, -35.0, 5.9, 8.6, 0.9], [3.0, -37.0, 5.3, 7.6, 1.0],
];

export function barrioLejano(f: Fondo) {
  for (const t of TERRACES) terrace(f, t);
  bridge(f);
  for (const [u, v, y0, y1, w] of STAIRS) steps(f, u, v, y0, y1, w);
  plazuela(f, 5.3);
  chapel(f, -6.9, -38.8, 6.6);
  for (const h of HOUSES) casa(f, h);
  greenery(f);
  for (const [u, v, y] of [[-3.0, -28.0, 3.3], [9.9, -26.6, 4.5], [-8.0, -32.2, 4.3], [9.3, -31.0, 6.7], [1.2, -38.0, 7.6], [9.0, -35.8, 8.6]] as const) {
    streetLamp(f, u, v, y);
  }
}

/** Terraza: cuerpo de piedra desde el agua, suelo de su tipo, albardilla clara, piedras sueltas y matas que cuelgan. */
function terrace(f: Fondo, [u0, u1, v0, depth, top, kind]: Terrace) {
  const w = u1 - u0;
  const u = (u0 + u1) / 2;
  const v = v0 - depth / 2;
  f.box(w, top + 3.2, depth, WALL[kind], u, -3.2, v);
  f.box(w, 0.08, depth - 0.1, TOP[kind], u, top, v - 0.05);
  if (kind === 'roca') {
    // Peñascos a la orilla, solo donde el agua se ve (a la derecha).
    if (u0 > 3) for (let x = u0 + 1; x < u1; x += f.rnd(1.6, 2.6)) f.box(f.rnd(0.8, 1.5), f.rnd(0.5, 1.2), f.rnd(0.7, 1.2), f.pick(['#9C978F', '#A8754A', '#8E8A84']), x, top - 0.6, v0 + 0.2, f.rnd(-0.5, 0.5));
    return;
  }
  f.box(w + 0.04, 0.16, 0.34, '#E9D6B4', u, top - 0.08, v0 - 0.15);
  // Sillares sueltos en la cara del muro.
  for (let x = u0 + 0.6; x < u1 - 0.4; x += f.rnd(1.6, 2.8)) {
    const h = f.rnd(0.16, 0.3);
    f.box(f.rnd(0.4, 0.8), h, 0.06, f.pick(['#BE9F76', '#D8BC94']), x, top - f.rnd(0.5, 1.3), v0 + 0.02);
  }
  // Matas y buganvillas que caen sobre el muro.
  for (let x = u0 + f.rnd(0.3, 1.8); x < u1 - 0.3; x += f.rnd(1.8, 3.4)) {
    const pink = f.chance(0.45);
    f.box(f.rnd(0.6, 1.1), f.rnd(0.5, 0.9), 0.3, pink ? f.pick(['#D6287A', '#EE5B9F']) : f.pick(['#3E8A46', '#4F9A47']), x, top - 0.75, v0 + 0.08);
    f.box(0.5, 0.35, 0.4, '#3E9A47', x + 0.1, top, v0 - 0.2);
  }
}

/** Árboles agrupados: olivares a la izquierda, cipreses junto a casas y escaleras, pinos arriba a la derecha. */
function greenery(f: Fondo) {
  for (const [u, v, y] of [[-12.4, -32.6, 1.8], [-11.6, -36.2, 3.2], [-12.8, -37.0, 3.2], [-10.8, -45.0, 6.6], [-12.6, -44.2, 6.6], [-9.0, -46.0, 6.6], [-3.6, -44.6, 8.4], [-4.6, -29.6, 2.6]] as const) {
    olive(f, u, v, y);
  }
  for (const [u, v, y, h] of [[-2.6, -29.4, 3.3, 2.8], [2.6, -29.6, 3.3, 3.2], [-4.4, -40.4, 6.6, 3.4], [6.4, -33.6, 5.9, 2.6], [12.0, -29.6, 4.5, 3.0], [-2.6, -44.2, 9.4, 3.0], [16.2, -36.4, 8.6, 3.4]] as const) {
    cypress(f, u, v, y, h);
  }
  for (const [u, v, y, s] of [[8.4, -44.0, 10.6, 1.1], [13.2, -43.8, 10.6, 1.25], [-8.8, -44.6, 8.4, 1.0], [15.8, -42.0, 10.6, 0.9]] as const) pine(f, u, v, y, s);
  for (const [u, v, y] of [[-7.8, -40.6, 6.6], [-11.6, -40.0, 5.0], [1.2, -45.0, 9.4], [12.2, -39.6, 8.6], [16.0, -32.0, 6.7], [-3.2, -46.0, 8.4], [7.0, -45.2, 10.6], [-12.0, -41.2, 5.0]] as const) {
    shrub(f, u, v, y, f.rnd(0.8, 1.3));
  }
  // Huerto con bancales sobre la terraza alta de la izquierda.
  for (let i = 0; i < 4; i++) f.box(2.6, 0.18, 0.4, i % 2 ? '#5E9A3E' : '#6FA84A', -6.4, 8.4, -44.6 - i * 0.6);
  f.box(3.4, 0.5, 0.12, STONE, -6.0, 8.4, -41.6);
}
