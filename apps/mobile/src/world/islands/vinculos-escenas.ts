import { shade } from '../blocks';
import { C } from '../kit';
import { bougainvillea, hangingLantern, lanternPost, type Plaza, pot, V } from './vinculos-plaza';

/*
 * Los lugares de la Plaza de los Vínculos: el arco de entrada, la fuente de
 * los Encuentros, la mesa de Conversar bajo su árbol, la glorieta de Mi
 * familia y el rincón del músico. Coordenadas (u, v) de la plaza girada.
 */

const HEART = ['.RR.RR.', 'RRRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...'];
const NOTES = ['.RRRRR', '.R...R', '.R...R', 'RR..RR', 'RR..RR'];
const SKIN = ['#E0AC7E', '#B57A4F', '#F1C8A0', '#8D5A3B'];
const BACKDROPS = ['#BFE3F2', '#F6D6C2', '#D7EBC9', '#F3D1DC', '#E8E0F5', '#FCE7B0'];
const CLOTHES = ['#3B6FD8', '#E5484D', '#2E9E5B', '#F2B233', '#8C6CF0', '#E8643C'];

/** Arco de entrada cubierto de buganvillas, con dos farolitos: enmarca la llegada. */
export function entryArch(p: Plaza, v: number, level: number) {
  for (const s of [-1, 1]) {
    p.box(0.95, 0.3, 0.95, V.stoneDark, s * 1.55, 0, v).box(0.7, 2.5, 0.7, V.stone, s * 1.55, 0.3, v).box(0.88, 0.16, 0.88, V.stoneLight, s * 1.55, 2.8, v);
    hangingLantern(p, s * 1.0, 2.95, v + 0.25, level, 0.22);
  }
  p.box(4.3, 0.4, 0.82, V.stone, 0, 2.95, v).box(4.5, 0.12, 0.92, V.stoneLight, 0, 3.35, v);
  p.box(2.4, 0.06, 1.0, V.stoneLight, 0, 0, v);
  // Una mata grande sobre el dintel y una cascada por el pilar izquierdo.
  for (const [u, y, s] of [[-1.9, 3.35, 1.3], [-0.8, 3.45, 1.0], [0.4, 3.45, 0.9], [1.6, 3.35, 0.8], [-2.05, 2.3, 0.85], [-2.1, 1.3, 0.75], [-1.95, 0.3, 0.7], [2.0, 2.2, 0.6]] as const) {
    bougainvillea(p, u, y, v + 0.1, s);
  }
  for (const u of [-0.55, 0.05, 0.6]) p.leaf(0.22, 0.5, 0.22, V.boug[0], u, 2.45, v + 0.3);
}

/** Fuente de los Encuentros: pileta de piedra con agua que brilla, dos platos y chorros. */
export function fountain(p: Plaza, u: number, v: number, level: number) {
  for (const t of [0, Math.PI / 4]) {
    p.box(2.8, 0.12, 2.8, V.stoneDark, u, 0, v, t).box(2.5, 0.5, 2.5, V.stone, u, 0.12, v, t);
    p.light(2.16, 0.05, 2.16, u, 0.6, v, level, V.waterGlow, V.water, t);
    p.box(0.95, 0.14, 0.95, V.stoneLight, u, 1.45, v, t);
    p.light(0.75, 0.04, 0.75, u, 1.59, v, level, V.waterGlow, V.water, t);
  }
  p.box(0.42, 0.85, 0.42, V.stoneLight, u, 0.62, v).box(0.24, 0.4, 0.24, V.stoneLight, u, 1.6, v);
  p.box(0.5, 0.1, 0.5, V.stone, u, 2.0, v).box(0.16, 0.2, 0.16, V.boug[0], u, 2.1, v);
  const [x, z] = p.pt(u, v);
  p.k.jets(x, 2.05, z, 10, 0.6);
  // Flores en los huecos de la estrella de piedra.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 2;
    const fu = u + Math.sin(a) * 2.0;
    const fv = v + Math.cos(a) * 2.0;
    p.box(0.55, 0.32, 0.55, V.leaf[1], fu, 0, fv).box(0.2, 0.14, 0.2, i % 2 ? '#FFFFFF' : V.boug[1], fu + 0.1, 0.32, fv + 0.08);
  }
}

/** Árbol grande de copa ancha, con faroles colgados de sus ramas: da sombra a la mesa de Conversar. */
export function shadeTree(p: Plaza, u: number, v: number, y: number, level: number) {
  for (const [du, dv, t] of [[0.45, 0, 0], [-0.45, 0.05, 0], [0, 0.45, Math.PI / 2], [0.05, -0.45, Math.PI / 2]] as const) {
    p.box(0.6, 0.28, 0.3, V.woodDark, u + du, y, v + dv, t);
  }
  p.box(0.8, 2.6, 0.8, C.trunk, u, y, v).box(0.6, 0.9, 0.6, C.trunk, u + 0.15, y + 2.6, v + 0.1);
  p.box(2.4, 0.3, 0.34, C.trunk, u + 1.2, y + 2.9, v + 0.6, -0.5).box(2.0, 0.3, 0.34, C.trunk, u - 1.0, y + 3.0, v + 0.3, 0.4).box(0.34, 0.3, 1.8, C.trunk, u + 0.3, y + 3.1, v - 0.9);
  // Copa ancha en grupos a distintas alturas: abajo más oscura, arriba puntas claras que agarran el sol.
  const cu = u + 0.2;
  const cv = v + 0.3;
  for (const [du, dv, dy, w, h, d, c] of [
    [0, 0, 3.6, 3.0, 1.2, 2.6, 0], [-1.6, 0.6, 3.4, 2.0, 1.0, 1.8, 1], [1.5, 0.9, 3.5, 2.0, 1.0, 1.8, 1], [-1.2, -1.3, 3.7, 2.0, 1.1, 1.8, 0],
    [1.3, -1.0, 3.8, 1.9, 1.0, 1.8, 1], [0.2, 1.6, 3.3, 2.2, 0.9, 1.4, 1], [-2.6, -0.2, 3.6, 1.4, 0.9, 1.6, 2], [2.3, 0.2, 3.5, 1.2, 0.9, 1.4, 2],
    [0, 0, 4.6, 2.6, 1.0, 2.2, 2], [-1.0, 0.5, 4.5, 1.4, 0.9, 1.4, 2], [1.1, -0.4, 4.7, 1.4, 0.9, 1.4, 2], [0.1, -0.2, 5.4, 1.4, 0.7, 1.2, 3],
  ] as const) {
    p.leaf(w, h, d, V.leaf[c], cu + du, y + dy, cv + dv);
  }
  for (const [du, dv] of [[-0.8, 0.6], [0.9, 0.3], [0.1, -1.0], [-1.6, -0.5], [1.5, 1.0]] as const) p.leaf(0.7, 0.45, 0.7, V.leaf[3], cu + du, y + 5.25, cv + dv);
  for (const [du, dv] of [[1.6, 1.5], [0.2, 2.0], [-1.7, 1.2], [2.1, -0.6]] as const) hangingLantern(p, cu + du, y + 3.35, cv + dv, level, 0.35);
}

/** Conversar: mesa redonda con tazas, un florero y cuatro vecinos sentados (dos mayores, dos más jóvenes). */
export function roundTable(p: Plaza, u: number, v: number, y: number) {
  p.box(0.6, 0.06, 0.6, V.woodDark, u, y, v).box(0.2, 0.56, 0.2, V.woodDark, u, y + 0.06, v);
  for (const t of [0, Math.PI / 4]) p.box(1.45, 0.07, 1.45, '#B07A45', u, y + 0.62, v, t);
  for (const [du, dv] of [[-0.42, 0.18], [0.42, 0.2], [-0.25, -0.42], [0.28, -0.4]] as const) p.box(0.1, 0.1, 0.1, C.white, u + du, y + 0.69, v + dv);
  p.box(0.16, 0.18, 0.16, V.terra, u, y + 0.69, v).box(0.2, 0.12, 0.2, V.leaf[2], u, y + 0.87, v);
  p.box(0.1, 0.1, 0.1, V.boug[1], u + 0.06, y + 0.95, v + 0.04).box(0.08, 0.08, 0.08, C.white, u - 0.07, y + 0.93, v - 0.03);
  for (const [du, dv, senior] of [[-0.62, -0.72, true], [0.66, -0.68, true], [-0.95, 0.36, false], [0.92, 0.42, false]] as const) {
    const turn = Math.atan2(du, dv);
    const r = Math.hypot(du, dv);
    p.box(0.42, 0.24, 0.42, V.wood, u + du, y, v + dv, turn);
    p.box(0.44, 0.52, 0.07, V.woodDark, u + du + (du / r) * 0.2, y + 0.24, v + dv + (dv / r) * 0.2, turn);
    p.npc(u + du, v + dv, y + 0.02, [-du, -dv], 'sit', senior);
  }
}

/**
 * Mi familia: pared de fotos enmarcadas (retratos genéricos, sin datos) bajo un alero corto de tejas,
 * con una pérgola delante: desde arriba se ven las fotos entre las vigas.
 */
export function photoPavilion(p: Plaza, u: number, v: number, y: number, level: number) {
  const d = y + 0.22;
  p.box(3.6, 0.22, 2.8, V.wood, u, y, v).box(1.4, 0.11, 0.35, V.stoneLight, u, y, v + 1.57);
  const wv = v - 1.15;
  p.box(3.3, 2.6, 0.25, V.cream, u, d, wv);
  for (const su of [-1, 1]) p.box(0.26, 2.9, 0.32, V.woodDark, u + su * 1.7, d, wv);
  [1.4, 1.0, 0.55].forEach((dd, i) => p.box(3.9, 0.2, dd, i % 2 ? V.terraLight : V.terra, u, d + 2.6 + i * 0.2, wv + 0.2 - i * 0.05));
  for (let i = 0; i < 7; i++) p.box(0.5, 0.12, 0.14, i % 2 ? V.terraDark : V.terraLight, u - 1.65 + i * 0.55, d + 2.52, wv + 0.88);
  p.pixels(HEART, { R: p.k.color }, u, d + 3.2, wv + 0.1, 0.1);
  // Pérgola: postes delante, vigas hacia la pared y listones cruzados.
  for (const su of [-1, 1]) {
    p.box(0.2, 2.75, 0.2, V.woodDark, u + su * 1.65, d, v + 1.2).box(0.14, 0.14, 2.6, V.wood, u + su * 1.65, d + 2.75, v);
  }
  for (const dv of [1.2, 0.55, -0.1]) p.box(3.7, 0.1, 0.12, V.wood, u, d + 2.89, v + dv);
  bougainvillea(p, u - 1.7, d + 2.55, v + 1.1, 0.75);
  // Seis fotos: marco, fondo y una o dos personas simples.
  const fv = wv + 0.15;
  for (let n = 0; n < 6; n++) {
    const col = (n % 3) - 1;
    const fu = u + col * 0.95;
    const fy = d + 0.55 + Math.floor(n / 3) * 0.75;
    const pair = n % 2 === 0;
    const fw = pair ? 0.72 : 0.6;
    p.box(fw, 0.62, 0.05, n % 3 === 1 ? '#D9A441' : V.wood, fu, fy, fv).box(fw - 0.12, 0.5, 0.07, BACKDROPS[n]!, fu, fy + 0.06, fv);
    for (const [i, du] of (pair ? [-0.14, 0.14] : [0]).entries()) {
      p.box(0.2, 0.13, 0.09, CLOTHES[(n + i) % CLOTHES.length]!, fu + du, fy + 0.06, fv).box(0.11, 0.12, 0.09, SKIN[(n + i) % SKIN.length]!, fu + du, fy + 0.19, fv);
    }
  }
  pot(p, u - 1.3, v - 0.55, d, V.boug[0]);
  pot(p, u + 1.3, v - 0.55, d, C.white);
  hangingLantern(p, u, d + 2.89, v + 1.2, level, 0.3);
  // Dos vecinos conversan delante de las fotos (sus cabezas no las tapan desde la cámara).
  p.npc(u - 1.0, v + 0.75, d, [0.7, 0.5], 'talk', true, { hand: 'bolso' });
  p.npc(u + 1.0, v + 0.85, d, [-0.7, 0.45], 'talk', false);
}

/** Rincón del músico: alfombra, banquito, guitarrista, pizarra con notas, farol y quien escucha. */
export function musicCorner(p: Plaza, u: number, v: number, y: number, level: number) {
  p.box(2.2, 0.03, 1.5, '#B5452F', u, y, v).box(1.9, 0.035, 1.2, '#E8C27A', u, y, v).box(1.6, 0.04, 0.9, '#B5452F', u, y, v);
  p.box(0.5, 0.045, 0.5, '#3B6FD8', u, y, v, Math.PI / 4);
  const sv = v - 0.1;
  p.box(0.42, 0.44, 0.42, V.wood, u, y + 0.04, sv);
  p.npc(u, sv, y + 0.26, [-0.15, 1], 'sit', true, { hat: 'sombrero-paja' });
  // Guitarra sobre las piernas, con el mástil hacia su izquierda.
  const gv = sv + 0.3;
  p.box(0.4, 0.2, 0.1, '#C98A4B', u - 0.05, y + 0.48, gv).box(0.32, 0.24, 0.1, '#C98A4B', u - 0.05, y + 0.68, gv);
  p.box(0.1, 0.1, 0.02, '#3A2414', u - 0.05, y + 0.68, gv + 0.055).box(0.5, 0.07, 0.06, V.woodDark, u + 0.38, y + 0.78, gv).box(0.12, 0.1, 0.07, V.woodDark, u + 0.67, y + 0.77, gv);
  // Pizarra con dos notas musicales.
  const bu = u + 1.6;
  const bv = v - 0.4;
  for (const s of [-1, 1]) p.box(0.07, 1.4, 0.07, V.woodDark, bu + s * 0.35, y, bv);
  p.box(0.86, 0.96, 0.05, V.wood, bu, y + 0.5, bv + 0.03).box(0.76, 0.86, 0.06, '#2F4A3A', bu, y + 0.55, bv + 0.04);
  p.pixels(NOTES, { R: '#F4F1E8' }, bu, y + 0.75, bv + 0.09, 0.09);
  lanternPost(p, u - 1.9, v + 0.2, y, level);
  p.npc(u - 1.1, v + 0.45, y, [0.8, -0.2], 'idle', true, { hand: 'baston' });
}

/** Banca de madera con cojines a cuadros azules y blancos, mirando hacia (du, dv). */
export function cushionBench(p: Plaza, u: number, v: number, look: readonly [number, number]) {
  const t = Math.atan2(look[0], look[1]);
  // Caja en coordenadas propias de la banca (x a lo largo del asiento, z hacia donde mira).
  const part = (w: number, h: number, d: number, c: string, lx: number, y: number, lz: number) =>
    p.box(w, h, d, c, u + Math.cos(t) * lx + Math.sin(t) * lz, y, v - Math.sin(t) * lx + Math.cos(t) * lz, t);
  for (const lx of [-0.6, 0.6]) part(0.12, 0.3, 0.42, V.woodDark, lx, 0, 0);
  part(1.5, 0.08, 0.48, V.wood, 0, 0.3, 0);
  part(1.5, 0.45, 0.07, V.wood, 0, 0.38, -0.22);
  [-0.54, -0.18, 0.18, 0.54].forEach((lx, i) => part(0.34, 0.07, 0.42, i % 2 ? '#F4F6FA' : '#3B6FD8', lx, 0.38, 0.02));
}

/** Gato naranja dormido en la escalinata. */
export function cat(p: Plaza, u: number, v: number, y: number) {
  const fur = '#E8964A';
  const stripe = shade(fur, 0.8);
  p.box(0.44, 0.17, 0.22, fur, u, y, v).box(0.06, 0.18, 0.23, stripe, u - 0.05, y, v).box(0.06, 0.18, 0.23, stripe, u + 0.09, y, v);
  p.box(0.19, 0.17, 0.18, fur, u + 0.27, y + 0.03, v + 0.02).box(0.05, 0.06, 0.05, fur, u + 0.22, y + 0.2, v + 0.02).box(0.05, 0.06, 0.05, fur, u + 0.33, y + 0.2, v + 0.02);
  p.box(0.12, 0.08, 0.04, C.white, u + 0.27, y + 0.03, v + 0.11).box(0.3, 0.06, 0.07, fur, u - 0.3, y, v + 0.08, 0.3);
}
