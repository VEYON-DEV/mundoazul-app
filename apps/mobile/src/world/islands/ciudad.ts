import { SHOP_IDS } from '@mundoazul/shared';
import * as THREE from 'three';
import { blockGroup, C, car, type IslandLayout, type Kit, place, type Pt } from '../kit';
import { SHOP_PIECES } from '../shop-pieces';
import { FACING, farShore, lakeside, shore } from './ciudad-lago';
import { sign } from './ciudad-letreros';

/*
 * Mi ciudad: un barrio a orillas del lago, visto de cerca. Adelante tu casa de
 * dos pisos con su jardín (donde aparece lo que compras) y el camino de piedra
 * por donde paseas; detrás, la plaza con su pileta, la iglesia y las casas de
 * colores; al fondo el malecón con el mercadito y el muelle para viajar, y el
 * lago hasta la otra orilla. Cruzando la avenida, la municipalidad, la
 * panadería, el parque con glorieta y las combis. Lo de la plaza, la iglesia y
 * el malecón va de frente a la cámara (coordenadas `shore`).
 */

const HOUSE: Pt = [-5.5, 3.4];
const TERRACOTTA = ['#C2461F', '#D2552C'] as const;
const WALL_STONE = '#CDB79A';
const WALL_CAP = '#E6D3B2';

export function ciudad(k: Kit): IslandLayout {
  k.base('#7CCB5B', '#8AD468');
  lakeside(k);
  farShore(k);
  streets(k);
  home(k);
  garden(k);
  yard(k);
  plaza(k);
  church(k);
  rowHouses(k);
  downtown(k);
  park(k);
  traffic(k);
  signs(k);
  return {
    // Desde el jardín: tu puerta a la derecha, la plaza y su pileta al medio, el muelle y el lago arriba.
    heart: [-8.8, 0.6, 4.2],
    insideDist: 17,
    route: [[-5.5, 6.6], [-5.5, 9.0]],
  };
}

function streets(k: Kit) {
  const { b } = k;
  // Paseo peatonal al norte, avenida con veredas al este y el pasaje detrás de tu casa.
  k.tiles(1.4, 16.8, 34.2, 3, '#E9DCC4', '#DDCBAD', 1.5);
  k.ground(3.1, 1.75, 3, 27.1, '#7E889C');
  for (let z = -11.2; z < 14.6; z += 1.5) b.box(0.1, 0.02, 0.7, C.white, 3.1, 0.05, z);
  b.box(1, 0.1, 27.1, '#D8CDB8', 1.1, 0, 1.75).box(1, 0.1, 27.1, '#D8CDB8', 5.1, 0, 1.75);
  k.tiles(-3.5, 0.65, 8.2, 1.3, '#E3CDA8', '#D6BC92', 1.3);
  for (const z of [-9, -2, 5, 12]) k.lamp(5.4, z);
  for (const x of [-12, -7.5, 4, 9, 14]) k.lamp(x, 15.55);
}

/** Tu casa: dos pisos de adobe pintado, techo de tejas, puerta azul y balcón con buganvilias. */
function home(k: Kit) {
  const { b } = k;
  const [x, z] = HOUSE;
  const front = z + 1.8;
  b.box(4.8, 0.3, 3.8, '#D2BE9C', x, 0, z).box(4.6, 2.1, 3.6, '#FFF1DC', x, 0, z);
  b.box(4.72, 0.16, 3.72, '#E2A15B', x, 2.1, z).box(4.6, 1.75, 3.6, '#FFE6C2', x, 2.26, z);
  ([[5.4, 4.4], [4.7, 3.7], [3.8, 2.8], [2.7, 1.7], [1.5, 0.6]] as const).forEach(([w, d], i) => b.box(w, 0.3, d, TERRACOTTA[i % 2]!, x, 4.01 + i * 0.3, z));
  // Bordes de las tejas en los dos lados que ve la cámara.
  for (let i = 0; i < 10; i++) b.box(0.3, 0.16, 0.14, i % 2 ? '#A93A17' : '#D86A3C', x - 2.45 + i * 0.54, 3.86, z + 2.15);
  for (let i = 0; i < 7; i++) b.box(0.14, 0.16, 0.3, i % 2 ? '#A93A17' : '#D86A3C', x + 2.65, 3.86, z - 1.65 + i * 0.55);
  b.box(0.45, 1.3, 0.45, '#9A5B2E', x + 1.4, 4.3, z - 0.9);
  k.puffs(x + 1.4, 5.7, z - 0.9);

  // Puerta azul con su marco, escalón con manta (ahí se echa el gato) y farol junto a la puerta.
  b.box(1.15, 1.85, 0.08, '#F4E6C8', x, 0.12, front + 0.06).box(0.9, 1.6, 0.1, '#2F6FD0', x, 0.12, front + 0.08);
  b.box(0.3, 0.55, 0.04, '#2358B0', x - 0.2, 0.95, front + 0.14).box(0.3, 0.55, 0.04, '#2358B0', x + 0.2, 0.95, front + 0.14);
  b.box(0.08, 0.08, 0.06, '#E8B04A', x + 0.3, 0.85, front + 0.16).box(0.25, 0.18, 0.04, '#3B6FD8', x - 0.85, 1.3, front + 0.02);
  b.box(1.4, 0.12, 0.5, C.stone, x, 0, z + 2.05);
  ['#E5484D', '#FCD34D', '#2E9E5B', '#3B6FD8', '#E5484D'].forEach((c, i) => b.box(0.2, 0.02, 0.4, c, x - 0.4 + i * 0.2, 0.12, z + 2.05));
  b.box(0.06, 0.06, 0.3, C.metal, x + 0.85, 1.55, front + 0.15);
  k.light(0.2, 0.3, 0.2, x + 0.85, 1.25, front + 0.28, 0);

  // Ventanas encendidas con postigos verdes y maceteros.
  for (const sx of [-1.55, 1.55]) {
    k.light(0.75, 0.8, 0.06, x + sx, 0.8, front + 0.02, 0, '#FFE7A0', C.glass);
    b.box(0.2, 0.85, 0.05, '#2E8B6E', x + sx - 0.5, 0.78, front + 0.04).box(0.2, 0.85, 0.05, '#2E8B6E', x + sx + 0.5, 0.78, front + 0.04);
    b.box(0.95, 0.2, 0.25, '#9A5B2E', x + sx, 0.6, front + 0.13);
    for (const dx of [-0.3, 0, 0.3]) b.box(0.24, 0.16, 0.2, dx ? '#E0457B' : '#F7A1C4', x + sx + dx, 0.8, front + 0.14);
    k.light(0.6, 0.9, 0.06, x + sx * 1.15, 2.7, front + 0.02, 0, '#FFE7A0', C.glass);
  }
  for (const [dz, y] of [[-0.6, 0.8], [0.6, 2.7]] as const) k.light(0.06, 0.8, 0.7, x + 2.32, y, z + dz, 0, '#FFE7A0', C.glass);

  // Balcón de madera con buganvilias que caen y trepan por la esquina.
  b.box(2.2, 0.12, 0.7, C.woodDark, x, 2.4, front + 0.35).box(2.2, 0.08, 0.08, C.wood, x, 3.0, front + 0.66);
  for (let i = 0; i < 8; i++) b.box(0.06, 0.48, 0.06, C.wood, x - 1.05 + i * 0.3, 2.52, front + 0.66);
  k.light(0.7, 1.15, 0.06, x, 2.45, front + 0.02, 0, '#FFE7A0', C.glass);
  for (let i = 0; i < 9; i++) b.box(0.28, 0.22 + (i % 3) * 0.1, 0.2, ['#E0457B', '#F06A9B', '#C2306A'][i % 3]!, x - 1.1 + i * 0.27, 2.18 - (i % 3) * 0.1, front + 0.68);
  for (let i = 0; i < 7; i++) {
    b.box(0.36, 0.42, 0.2, i % 2 ? '#3E8B3A' : '#E0457B', x + 2.28, 0.4 + i * 0.5, front + 0.08);
    b.box(0.2, 0.36, 0.3, i % 2 ? '#E0457B' : '#4C9E3F', x + 2.38, 0.6 + i * 0.5, front - 0.2);
  }
}

/** Muro bajo de piedra (a lo largo de x o z) con remate, macetas encima y un hueco opcional. */
function lowWall(k: Kit, x1: number, z1: number, x2: number, z2: number, gap?: readonly [number, number]) {
  const alongX = Math.abs(z2 - z1) < 0.01;
  const a0 = alongX ? Math.min(x1, x2) : Math.min(z1, z2);
  const a1 = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
  const spans: [number, number][] = gap ? [[a0, gap[0]], [gap[1], a1]] : [[a0, a1]];
  for (const [s0, s1] of spans) {
    if (s1 - s0 < 0.1) continue;
    const m = (s0 + s1) / 2;
    const [px, pz] = alongX ? [m, z1] : [x1, m];
    const [w, d] = alongX ? [s1 - s0, 0.3] : [0.3, s1 - s0];
    k.b.box(w, 0.5, d, WALL_STONE, px, 0, pz).box(w + 0.08, 0.08, d + 0.08, WALL_CAP, px, 0.5, pz);
    for (let a = s0 + 0.9; a < s1 - 0.5; a += 2.2) {
      const [qx, qz] = alongX ? [a, z1] : [x1, a];
      k.b.box(0.3, 0.26, 0.3, '#C4673A', qx, 0.58, qz).box(0.34, 0.18, 0.34, '#4C9E3F', qx, 0.84, qz);
      k.b.box(0.16, 0.12, 0.16, k.pick(C.petals), qx + 0.06, 1.0, qz - 0.04);
    }
  }
}

/** El jardín: muros bajos, portón con faroles, el camino de piedra y flores donde no va lo que compras. */
function garden(k: Kit) {
  const { b } = k;
  lowWall(k, -10.6, 14.6, -0.4, 14.6, [-6.1, -4.9]);
  lowWall(k, -10.6, 5.4, -10.6, 14.6);
  lowWall(k, -0.4, 5.4, -0.4, 14.6);
  lowWall(k, -10.6, 5.4, -7.9, 5.4);
  lowWall(k, -3.1, 5.4, -0.4, 5.4);
  for (const gx of [-6.25, -4.75]) {
    b.box(0.36, 0.95, 0.36, WALL_STONE, gx, 0, 14.6).box(0.42, 0.08, 0.42, WALL_CAP, gx, 0.95, 14.6);
    k.light(0.22, 0.28, 0.22, gx, 1.03, 14.6, 0);
  }
  for (let zz = 5.9; zz < 14.6; zz += 0.62) b.box(0.9, 0.05, 0.5, '#E6D5B8', HOUSE[0], 0, zz);
  // Lo comprado tiene su sitio fijo (shop-pieces): las flores van en los bordes libres.
  for (let i = 0; i < 24; i++) k.flower(b, i % 2 ? -4.15 : -4.45, 6.1 + i * 0.3);
  for (let x = -10.2; x < -6.6; x += 0.36) k.flower(b, x, 14.15);
  for (let x = -3.5; x < -0.8; x += 0.36) k.flower(b, x, 14.15);
  for (let zz = 5.8; zz < 13.8; zz += 0.4) k.flower(b, -10.25, zz);
  k.hedge(-0.75, 9.4, 0.3, 5.2, 0.55, '#4C9E3F');
  k.bush(-1.5, 6.0, '#5AAE4E', '#F59E0B');
  k.bush(-10.0, 6.3, '#4C9E3F', '#E0457B');
}

/** Lo que compras en la tienda aparece en tu jardín. */
function yard(k: Kit) {
  const items = new Map(SHOP_IDS.map((id) => [id, k.group(() => SHOP_PIECES[id].yard(k, HOUSE))] as const));
  k.onProgress((p) => {
    for (const [id, obj] of items) obj.visible = p.owned.has(id);
  });
}

/** Piezas giradas como el malecón alrededor de (u, w): cajas y ventanas encendidas en coordenadas locales (+z hacia la cámara). */
function facing(k: Kit, u: number, w: number) {
  const at = place(...shore(u, w), FACING);
  return {
    box(bw: number, bh: number, bd: number, c: string, lx: number, y: number, lz: number) {
      const [x, z] = at(lx, lz);
      k.b.box(bw, bh, bd, c, x, y, z, FACING);
    },
    light(bw: number, bh: number, bd: number, lx: number, y: number, lz: number, on = '#FFE7A0') {
      const [x, z] = at(lx, lz);
      k.b.box(bw, bh, bd, C.glass, x, y, z, FACING);
      k.glow(0).box(bw + 0.03, bh + 0.03, bd + 0.03, on, x, y - 0.015, z, FACING);
    },
  };
}

/** La plaza: baldosas hasta el malecón, pileta de dos tazas, bancas a la sombra y el mercadito junto al muelle. */
function plaza(k: Kit) {
  const p = facing(k, 0, 0);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) p.box(1, 0.065, 1, (i + j) % 2 ? '#E7CFA6' : '#D9B98A', -3.6 + i, 0, 0.75 + j);
  // Pileta octogonal (dos cuadrados girados, el segundo apenas más bajo para que no peleen) con chorros.
  const [fx, fz] = shore(-1.6, 4.1);
  [FACING, FACING + Math.PI / 4].forEach((r, i) => {
    const dy = i * 0.02;
    k.b.box(2.2, 0.45 - dy, 2.2, '#D8C7A4', fx, 0, fz, r).box(1.85, 0.05, 1.85, '#5FB8EA', fx, 0.42 - dy, fz, r);
    k.b.box(1.05, 0.2 - dy, 1.05, '#D8C7A4', fx, 1.25, fz, r).box(0.82, 0.04, 0.82, '#5FB8EA', fx, 1.43 - dy, fz, r);
  });
  k.b.box(0.42, 0.85, 0.42, '#CBB894', fx, 0.4, fz).box(0.22, 0.45, 0.22, '#CBB894', fx, 1.45, fz).box(0.3, 0.14, 0.3, '#E8643C', fx, 1.9, fz);
  k.jets(fx, 1.62, fz, 8, 0.5);

  // Bancas a los lados mirando la pileta, cada una bajo un molle; faroles, maceta y quienes conversan.
  k.bench(...shore(-3.85, 4.1), FACING + Math.PI / 2, 2);
  k.bench(...shore(0.65, 4.1), FACING - Math.PI / 2, 1);
  for (const u of [-4.6, 1.4]) k.tree(...shore(u, 4.1), 1.8, '#5DAE4B', '#7CC35E');
  for (const u of [-3.85, 0.65]) k.lamp(...shore(u, 5.75));
  p.box(0.9, 0.35, 0.9, '#B5683C', -3.6, 0, 6.8);
  for (const [du, dw] of [[-0.2, -0.2], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [0, 0]] as const) p.box(0.18, 0.14, 0.18, k.pick(C.petals), -3.6 + du, 0.35, 6.8 + dw);
  k.npc(...shore(-2.7, 6.2), FACING + 2.6, 'talk');
  k.npc(...shore(-2.15, 6.45), FACING - 0.6, 'talk', false);

  // Mercadito a los lados del muelle: verduras y tejidos, de frente a quien pasea.
  k.stall(...shore(-3.6, 1.45), '#E5484D', ['#C38BE8', '#3B6FD8', '#F28AB0', '#F59E0B'], FACING, 1);
  k.stall(...shore(0.9, 1.45), '#2E9E5B', ['#E5484D', '#F59E0B', '#4E7A2E', '#FCD34D'], FACING, 2);
}

/** Iglesia colonial al lado de la plaza: nave de tejas y, del lado de la plaza, la torre con campanario y bandera. */
function church(k: Kit) {
  const c = facing(k, 4.8, 3.9);
  const wall = '#F6E7CC';
  const trim = '#FFF8EA';
  c.box(4.6, 0.3, 4.6, '#CDB89A', 0, 0, 0);
  c.box(3.4, 3.4, 4.2, wall, 0.4, 0.3, -0.2);
  [3.8, 2.6, 1.4].forEach((w, i) => c.box(w, 0.3, 4.6 - i * 0.2, TERRACOTTA[i % 2]!, 0.4, 3.7 + i * 0.3, -0.2));
  c.box(2.2, 0.9, 0.3, trim, 0.4, 3.7, 1.95);
  c.box(1.3, 2.0, 0.08, trim, 0.4, 0.3, 1.92);
  c.box(1.0, 1.7, 0.1, '#7A4E2D', 0.4, 0.3, 1.94);
  c.box(2.0, 0.15, 0.5, '#CDB89A', 0.4, 0, 2.55);
  c.light(0.5, 0.5, 0.06, 0.4, 2.55, 1.94, '#FFD88A');
  for (const lz of [-1.6, -0.5]) c.light(0.06, 0.9, 0.36, -1.32, 1.2, lz);
  // Torre: cornisas, campanario, remate de tejas, cruz y bandera de colores.
  c.box(1.5, 5.6, 1.5, wall, -1.75, 0.3, 1.2);
  for (const y of [3.0, 5.9]) c.box(1.7, 0.16, 1.7, trim, -1.75, y, 1.2);
  c.box(0.42, 0.62, 0.06, '#5B3A22', -1.75, 4.6, 1.96);
  c.box(0.06, 0.62, 0.42, '#5B3A22', -2.51, 4.6, 1.2);
  [1.4, 1.0, 0.6].forEach((w, i) => c.box(w, 0.36, w, TERRACOTTA[i % 2]!, -1.75, 6.06 + i * 0.36, 1.2));
  c.box(0.1, 0.6, 0.1, '#C9A66B', -1.75, 7.14, 1.2);
  c.box(0.4, 0.1, 0.1, '#C9A66B', -1.75, 7.48, 1.2);
  ['#E5484D', '#F28C28', '#FCD34D', '#FFFFFF', '#2E9E5B', '#3B6FD8', '#7B4FC0'].forEach((col, i) => c.box(0.1, 1.4, 0.04, col, -2.05 + i * 0.1, 2.2, 1.97));
}

/** Casa de dos pisos en la fila de colores del malecón (frente hacia la cámara). */
function townhouse(k: Kit, u: number, w: number, wall: string, balcony: boolean) {
  const h = facing(k, u, w);
  h.box(2.7, 3.4, 2.5, wall, 0, 0, 0);
  h.box(2.78, 0.12, 2.58, '#FFF4E0', 0, 1.7, 0);
  ([[3.0, 2.8], [2.3, 2.1], [1.4, 1.2]] as const).forEach(([rw, rd], i) => h.box(rw, 0.28, rd, TERRACOTTA[i % 2]!, 0, 3.4 + i * 0.28, 0));
  h.box(0.7, 1.3, 0.08, C.trunk, -0.6, 0, 1.27);
  for (const [lx, y] of [[0.6, 0.75], [-0.6, 2.25], [0.6, 2.25]] as const) h.light(0.55, 0.65, 0.06, lx, y, 1.27);
  if (balcony) {
    h.box(2.2, 0.1, 0.5, C.woodDark, 0, 2.0, 1.5);
    h.box(2.2, 0.08, 0.06, C.wood, 0, 2.5, 1.72);
    for (let i = 0; i < 6; i++) h.box(0.24, 0.2, 0.2, ['#E0457B', '#F59E0B', '#F06A9B'][i % 3]!, -0.9 + i * 0.36, 2.1, 1.6);
  } else {
    h.box(0.85, 0.2, 0.24, '#9A5B2E', 0.6, 0.58, 1.38);
    for (const dx of [-0.25, 0, 0.25]) h.box(0.2, 0.16, 0.18, dx ? '#F28AB0' : '#FCD34D', 0.6 + dx, 0.78, 1.38);
  }
}

function rowHouses(k: Kit) {
  townhouse(k, 9.2, 5.0, '#F2A096', true);
  townhouse(k, 12.05, 5.0, '#9CC8EE', false);
  const p = facing(k, 0, 0);
  for (let i = 0; i < 4; i++) p.box(1.2, 0.05, 1.3, i % 2 ? '#E3CDA8' : '#D6BC92', 8.2 + i * 1.2, 0, 6.95);
  k.walker([shore(7.8, 7.0), shore(12.6, 7.0)], 0.45, 0.3, true, false, { hand: 'canasta' });
}

/** Cruzando la avenida: municipalidad con balcones limeños, panadería, edificios y casas. */
function downtown(k: Kit) {
  const { b } = k;
  k.building(8.4, -5.2, 3.0, 3.6, 4.4, '#F6EBDD', '#C2461F', { door: C.trunk });
  for (const x of [7.7, 9.1]) {
    b.box(1.0, 1.1, 0.5, '#5B3A22', x, 2.1, -3.15).box(1.1, 0.12, 0.6, '#3E2716', x, 3.2, -3.15);
    for (let i = 0; i < 5; i++) b.box(0.06, 0.85, 0.02, '#A0703F', x - 0.4 + i * 0.2, 2.2, -2.89);
  }
  shop(k, 12.6, -4.8, '#FFF0D6', '#E8643C', ['.YYY.', 'YYYYY'], { Y: '#E8B04A' });
  k.npc(12.4, -2.7, Math.PI - 0.3, 'idle', true, { hand: 'bolso' });
  k.building(16.6, -5.6, 2.8, 3.0, 7, '#DDE8F5', '#3B6FD8');
  k.building(16.8, -12.6, 2.6, 2.6, 5, '#F6EBDD', '#C2461F');
  k.house(8.6, -11.8, 2.8, 2.4, '#FDE2C8', '#E8643C');
  k.house(12.6, -12.0, 2.8, 2.4, '#E0F2E9', '#C2461F');
  k.tiles(12.4, -1.9, 12, 1.2, '#E3CDA8', '#D6BC92', 1.2);
}

function park(k: Kit) {
  const { b } = k;
  k.ground(12.2, 8.6, 1.2, 12, C.sand);
  k.ground(12.2, 8.6, 12, 1.2, C.sand);
  k.gazebo(12.2, 8.6, '#C2461F', '#E8643C');
  k.npc(11.7, 9.0, 2.4, 'talk');
  k.npc(12.7, 8.3, -0.7, 'talk', false);
  for (const [x, z, h] of [[7.6, 4.0, 2.2], [16.8, 4.2, 2.6], [7.4, 13.4, 2.0], [7.6, 9.2, 2.4], [9.6, 11.6, 1.8], [15.0, 5.8, 2.0]] as const) k.tree(x, z, h);
  k.tree(10.0, 4.4, 2.0, '#8E6CD0', '#B08DE6');
  k.bench(9.4, 7.0, 0, 1);
  k.bench(15.0, 10.2, Math.PI);
  k.flowerBed(9.6, 9.8, 1.6, 1.0);
  k.flowerBed(14.8, 7.2, 1.6, 1.0);
  // Columpios.
  for (const x of [14.6, 16.8]) b.box(0.12, 1.9, 0.12, '#E8643C', x, 0, 12.8);
  b.box(2.4, 0.12, 0.12, '#E8643C', 15.7, 1.9, 12.8);
  for (const x of [15.2, 16.2]) {
    for (const dx of [-0.18, 0.18]) b.box(0.03, 1.45, 0.03, '#8E949E', x + dx, 0.5, 12.8);
    b.box(0.45, 0.06, 0.3, C.wood, x, 0.45, 12.8);
  }
  k.walker([[6.4, 2.6], [18.2, 2.6], [18.2, 14.6], [6.4, 14.6]], 0.5, 0.3, true, true);
}

function traffic(k: Kit) {
  const ns = [[3.85, -12.2], [3.85, 14.4], [2.35, 14.4], [2.35, -12.2]] as const;
  k.mover(combi(), ns, 1.8, 0.1, 0.06);
  k.mover(car('#E5484D'), ns, 2.2, 0.45, 0.06);
  k.mover(car('#FCD34D'), ns, 2.0, 0.75, 0.06);
}

/** Letreros de los tres lugares, de frente a la cámara: junto a tu puerta, a la entrada de la plaza y en el arco del muelle. */
function signs(k: Kit) {
  sign(k, -7.6, 6.15, { text: 'Mi casa', icon: 'casa', accent: '#E8643C', y: 1.45, r: FACING, px: 0.05, post: true });
  sign(k, ...shore(-0.6, 7.0), { text: 'La plaza', icon: 'pileta', accent: '#E8643C', y: 0.45, r: FACING, px: 0.05, post: true });
  sign(k, ...shore(-1.6, 0.45), { text: 'Viajar', icon: 'velero', accent: '#2D6FD6', y: 2.3, r: FACING, px: 0.06 });
  const gate = facing(k, -1.6, 0.45);
  for (const lx of [-0.95, 0.95]) gate.box(0.16, 2.3, 0.16, '#7A4E2D', lx, 0, -0.1);
}

/** Tiendita con toldo a rayas y letrero de píxeles en el techo (frente hacia +z). */
function shop(k: Kit, x: number, z: number, wall: string, awning: string, sign: readonly string[], pal: Record<string, string>) {
  const { b } = k;
  b.box(2.6, 1.8, 2.6, wall, x, 0, z).box(2.8, 0.2, 2.8, '#C9B48A', x, 1.8, z);
  b.box(1.6, 0.8, 0.08, '#3B2A1E', x - 0.3, 0.7, z + 1.32).box(1.6, 0.1, 0.3, C.wood, x - 0.3, 0.65, z + 1.45);
  b.box(0.6, 1.3, 0.08, C.trunk, x + 0.85, 0, z + 1.32);
  for (let i = 0; i < 6; i++) b.box(0.45, 0.08, 0.7, i % 2 ? awning : C.white, x - 1.125 + i * 0.45, 1.5, z + 1.6);
  b.box(1.8, 0.7, 0.1, C.white, x, 2.0, z + 1.2);
  k.pixels(sign, pal, x, 2.1, z + 1.28, 0.2, 0, 0);
}

function combi(): THREE.Group {
  return blockGroup((b) => {
    b.box(0.7, 0.75, 1.9, '#F7F7F2', 0, 0.12, 0).box(0.72, 0.18, 1.92, '#3B6FD8', 0, 0.4, 0).box(0.72, 0.22, 1.5, '#9ED8F7', 0, 0.62, -0.1);
    b.box(0.6, 0.22, 0.05, '#9ED8F7', 0, 0.6, 0.96).box(0.5, 0.1, 0.4, '#E5484D', 0, 0.87, -0.5);
    for (const [px, pz] of [[-0.36, 0.6], [0.36, 0.6], [-0.36, -0.6], [0.36, -0.6]] as const) b.box(0.08, 0.24, 0.24, '#1B1B1B', px, 0.0, pz);
  });
}
