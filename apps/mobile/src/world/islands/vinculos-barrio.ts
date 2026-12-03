import { shade } from '../blocks';
import { bougainvillea, cypress, type Plaza, stairs, V } from './vinculos-plaza';

/*
 * El terreno de la Plaza de los Vínculos sube hacia el fondo: plaza alta,
 * rincón del músico y dos terrazas de barrio con casas rosadas y de
 * terracota, un campanario y cipreses. La escalera central sigue hasta el
 * mirador, como un camino que invita a ir más allá. Solo se camina abajo.
 */

/** Alturas de cada nivel (la entrada y la plaza de abajo van a ras del suelo). */
export const LEVEL = { plaza: 0.45, music: 0.9, barrio: 1.95, mirador: 3.3 } as const;

interface House {
  wall: string;
  roof: string;
  floors: 1 | 2;
  /** Lado de la casa que da al centro de la plaza (ahí lleva una ventana más). */
  side: -1 | 1;
  balcony?: boolean;
}

/** Bloques de piedra, escalinatas, portada y casas de las terrazas. */
export function slopes(p: Plaza, level: number) {
  const { plaza, music, barrio, mirador } = LEVEL;
  // Plaza alta con su escalinata ancha desde la entrada y un seto florido al pie del muro.
  p.box(12, plaza, 7, V.stoneDark, 0, 0, -2.1);
  for (const s of [-1, 1]) {
    p.box(4.0, 0.08, 0.3, V.stoneLight, s * 4, plaza, 1.25);
    p.box(3.8, 0.32, 0.26, V.leaf[0], s * 4.05, 0, 1.53);
    for (let i = 0; i < 6; i++) p.box(0.16, 0.12, 0.16, V.boug[(i + (s > 0 ? 1 : 0)) % 4]!, s * (2.6 + i * 0.6), 0.32, 1.55);
  }
  stairs(p, 0, 2.6, 4.0, 3, 0.15, 0.4, 0);
  stonework(p, -6, 6, 1.4, 0, plaza, 10);

  // Rincón del músico, tres peldaños más arriba.
  p.box(6.4, music, 3.0, V.stoneDark, 0, 0, -7.1);
  stairs(p, 0, -4.4, 3.0, 3, 0.15, 0.4, plaza);

  // Primera terraza del barrio: muro alto detrás del músico con portada y escalera al centro.
  for (const [u0, u1] of [[-7.4, -0.8], [0.8, 5.8]] as const) p.box(u1 - u0, barrio, 3.0, V.stone, (u0 + u1) / 2, 0, -10.1);
  p.box(1.6, music, 2.1, V.stoneDark, 0, 0, -9.65).box(1.6, barrio, 0.9, V.stone, 0, 0, -11.15);
  stairs(p, 0, -8.6, 1.6, 7, 0.15, 0.3, music);
  stonework(p, -3.2, 3.2, -8.6, music, barrio, 8);
  for (const [u0, u1] of [[-7.2, -1.3], [1.3, 5.6]] as const) p.box(u1 - u0, 0.5, 0.3, V.stoneLight, (u0 + u1) / 2, barrio, -8.75);
  for (const s of [-1, 1]) p.box(0.5, 1.5, 0.5, V.stone, s * 1.05, barrio, -8.85);
  p.box(2.8, 0.35, 0.6, V.stone, 0, barrio + 1.5, -8.85).box(3.0, 0.1, 0.7, V.stoneLight, 0, barrio + 1.85, -8.85);
  for (const [u, y, s] of [[-1.2, 1.9, 1.0], [0.3, 1.95, 0.8], [1.3, 1.85, 0.7], [-1.5, 0.9, 0.7], [1.5, 0.5, 0.6], [-2.6, 0.45, 0.8], [2.9, 0.45, 0.7]] as const) {
    bougainvillea(p, u, barrio + y, -8.7, s);
  }
  townhouse(p, -4.0, -10.2, barrio, 3.8, 2.3, { wall: V.rose, roof: V.terra, floors: 2, side: 1, balcony: true }, level);
  townhouse(p, 3.2, -10.2, barrio, 3.4, 2.3, { wall: V.salmon, roof: V.terraDark, floors: 2, side: -1, balcony: true }, level);
  bougainvillea(p, -2.0, barrio + 2.2, -9.0, 0.9);
  cypress(p, -6.6, -9.3, barrio, 3.4);
  cypress(p, 5.4, -9.3, barrio, 3.0);

  // Mirador: la terraza más alta, con el campanario y una casita crema.
  p.box(4.9, mirador, 3.2, V.stone, -3.15, 0, -13.2).box(1.4, mirador, 1.05, V.stone, 0, 0, -14.4).box(2.7, mirador, 1.5, V.stone, 2.05, 0, -12.35);
  p.box(1.4, barrio, 2.25, V.stoneDark, 0, 0, -12.73);
  stairs(p, 0, -11.6, 1.4, 9, 0.15, 0.25, barrio);
  for (const [u0, u1] of [[-5.4, -0.9], [0.9, 3.2]] as const) p.box(u1 - u0, 0.35, 0.22, V.stoneLight, (u0 + u1) / 2, mirador, -11.75);
  p.box(1.4, 0.45, 0.1, V.woodDark, 0, mirador, -14.85);
  townhouse(p, -3.3, -13.1, mirador, 2.8, 2.2, { wall: V.cream, roof: V.terraLight, floors: 1, side: 1 }, level);
  belltower(p, 1.7, -12.4, mirador, level);
  cypress(p, -5.2, -12.2, mirador, 3.0);
  cypress(p, -1.3, -14.2, mirador, 3.6);
  cypress(p, 3.0, -12.3, mirador, 2.6);
}

/** Casas a los costados de la plaza, a ras del suelo: se ven al girar la cámara y desde lejos. */
export function flankHouses(p: Plaza, level: number) {
  townhouse(p, -9.2, -1.6, 0, 3.2, 2.4, { wall: V.butter, roof: V.terra, floors: 2, side: 1, balcony: true }, level);
  townhouse(p, -9.4, 3.2, 0, 2.8, 2.2, { wall: V.rose, roof: V.terraDark, floors: 1, side: 1 }, level);
  townhouse(p, 8.6, -4.0, 0, 3.2, 2.4, { wall: V.rose, roof: V.terraLight, floors: 2, side: -1, balcony: true }, level);
  townhouse(p, 8.9, 0.6, 0, 2.8, 2.2, { wall: V.cream, roof: V.terra, floors: 1, side: -1 }, level);
  bougainvillea(p, -7.7, 1.4, -0.5, 0.9);
  bougainvillea(p, 7.1, 1.5, -3.0, 0.9);
}

/** Piedras sueltas en la cara de un muro (v = cara delantera): textura sin muchas cajas. */
function stonework(p: Plaza, u0: number, u1: number, v: number, y0: number, y1: number, n: number) {
  for (let i = 0; i < n; i++) {
    const h = p.k.rnd(0.12, Math.min(0.26, y1 - y0 - 0.06));
    p.box(p.k.rnd(0.35, 0.7), h, 0.06, shade(V.stoneDark, p.k.rnd(0.88, 1.08)), p.k.rnd(u0 + 0.4, u1 - 0.4), p.k.rnd(y0 + 0.03, y1 - h - 0.03), v + 0.02);
  }
}

/** Casa de barrio de frente a la plaza: puerta, ventanas con postigos verdes, balcón con flores y tejado escalonado. */
function townhouse(p: Plaza, u: number, v: number, y: number, w: number, d: number, o: House, level: number) {
  const h = o.floors * 1.6;
  const front = v + d / 2 + 0.03;
  p.box(w, h, d, o.wall, u, y, v).box(w + 0.08, 0.25, d + 0.08, shade(o.wall, 0.86), u, y, v);
  [d + 0.5, d - 0.2, d - 0.9, 0.5].forEach((dd, i) => p.box(w + 0.4, 0.22, dd, i % 2 ? shade(o.roof, 1.12) : o.roof, u, y + h + i * 0.22, v));
  p.box(0.55, 1.05, 0.06, V.woodDark, u - w / 4, y, front).box(0.7, 0.08, 0.12, V.stoneLight, u - w / 4, y + 1.05, front);
  for (let f = 0; f < o.floors; f++) {
    // Abajo se encienden desde el comienzo; arriba, con el avance de la esfera.
    const lvl = f === 0 ? level : p.k.autoLevel();
    for (const wu of f === 0 ? [u + w / 4] : [u - w / 4, u + w / 4]) shutteredWindow(p, wu, y + 0.55 + f * 1.6, front, lvl);
    p.light(0.06, 0.55, 0.5, u + o.side * (w / 2 + 0.03), y + 0.6 + f * 1.6, v, lvl, V.warm, V.glass);
  }
  if (o.balcony && o.floors > 1) balcony(p, u, y + 1.5, front, w * 0.75);
}

function shutteredWindow(p: Plaza, u: number, y: number, v: number, level: number) {
  p.light(0.46, 0.58, 0.05, u, y, v, level, V.warm, V.glass);
  for (const s of [-1, 1]) p.box(0.15, 0.6, 0.05, V.shutter, u + s * 0.33, y, v + 0.02);
  p.box(0.6, 0.06, 0.12, V.stoneLight, u, y - 0.06, v + 0.03);
}

/** Balcón con baranda de madera y jardinera de flores. */
function balcony(p: Plaza, u: number, y: number, front: number, w: number) {
  const n = Math.max(3, Math.round(w / 0.4));
  p.box(w, 0.1, 0.6, V.stoneLight, u, y, front + 0.28);
  for (let i = 0; i <= n; i++) p.box(0.05, 0.5, 0.05, V.woodDark, u - w / 2 + 0.05 + (i * (w - 0.1)) / n, y + 0.1, front + 0.55);
  p.box(w, 0.06, 0.07, V.woodDark, u, y + 0.6, front + 0.55).box(w - 0.1, 0.18, 0.18, V.terra, u, y + 0.62, front + 0.5);
  for (let i = 0; i < n; i++) p.box(0.16, 0.16, 0.14, i % 3 ? V.boug[i % 4]! : '#FFFFFF', u - w / 2 + 0.25 + (i * (w - 0.5)) / (n - 1), y + 0.8, front + 0.5);
}

/** Campanario crema con campana dorada que se ilumina y techo de tejas. */
function belltower(p: Plaza, u: number, v: number, y: number, level: number) {
  p.box(1.4, 4.0, 1.4, V.cream, u, y, v).box(1.6, 0.2, 1.6, V.stoneLight, u, y + 4.0, v);
  p.light(0.36, 0.6, 0.05, u, y + 2.4, v + 0.71, level, V.warm, V.glass);
  for (const su of [-1, 1]) for (const sv of [-1, 1]) p.box(0.3, 1.2, 0.3, V.cream, u + su * 0.55, y + 4.2, v + sv * 0.55);
  p.box(0.9, 1.0, 0.9, '#6A4A35', u, y + 4.2, v);
  p.light(0.45, 0.5, 0.45, u, y + 4.45, v + 0.25, level, '#FFE7A0', '#D9A93C');
  [1.7, 1.3, 0.9, 0.45].forEach((w, i) => p.box(w, 0.25, w, i % 2 ? V.terraLight : V.terra, u, y + 5.4 + i * 0.25, v));
  p.box(0.14, 0.3, 0.14, '#E2B13C', u, y + 6.4, v);
}
