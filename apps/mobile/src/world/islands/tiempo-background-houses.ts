import { shade } from '../blocks';
import { choose, H, type Hill } from './tiempo-background-kit';
import { T } from './tiempo-parts';

/*
 * Casas del pueblo del cerro: cada una con su volumen, su número de pisos y su
 * tejado (a dos aguas en hileras de teja, a cuatro aguas escalonado o de una
 * sola agua), zócalo de piedra, cornisa, puerta con jamba y escalón, ventanas
 * hundidas entre dintel, alféizar y postigos abiertos, y según la casa balcón
 * con flores, escalera exterior, logia arriba, chimenea o esquinas de sillar.
 */

/** Alto de cada piso. */
const FLOOR = 1.15;
/** Pendiente de los tejados a dos aguas. */
const PITCH = 0.55;

export interface House {
  x: number;
  z: number;
  /** Altura del suelo donde se apoya. */
  y: number;
  /** Ancho de la fachada y fondo. */
  w: number;
  d: number;
  floors: number;
  roof: 'dos' | 'cuatro' | 'una';
  /** La fachada mira a +x (hacia la plaza) en vez de a +z. */
  side?: boolean;
  balcony?: boolean;
  /** Escalera exterior que sube a la puerta del piso de arriba. */
  stair?: boolean;
  /** Último piso abierto en arcos (casa-torre). */
  loggia?: boolean;
  chimney?: boolean;
  /** Puerta a la izquierda (-1) o a la derecha (1) de la fachada. */
  door?: -1 | 1;
  wall: string;
  tile: string;
}

/** Caja en coordenadas de la casa: u a lo largo de la fachada (a la derecha de quien la mira), v hacia el frente. */
type Put = (wu: number, h: number, dv: number, c: string, u: number, y: number, v: number) => void;

function frame(hill: Hill, house: House) {
  const { x, z, side } = house;
  const at = (u: number, v: number): [number, number] => (side ? [x + v, z - u] : [x + u, z + v]);
  const put =
    (batch: Hill['b']): Put =>
    (wu, h, dv, c, u, y, v) => {
      const [px, pz] = at(u, v);
      if (side) batch.box(dv, h, wu, c, px, y, pz);
      else batch.box(wu, h, dv, c, px, y, pz);
    };
  return {
    box: put(hill.b),
    fol: put(hill.fol),
    lit(wu: number, h: number, dv: number, u: number, y: number, v: number) {
      const [px, pz] = at(u, v);
      if (side) hill.lit(dv, h, wu, px, y, pz);
      else hill.lit(wu, h, dv, px, y, pz);
    },
    /** Faldón de teja inclinado `tilt` (baja hacia +v), centrado en (u, cy, v). */
    slab(wu: number, dv: number, c: string, u: number, cy: number, v: number, tilt: number) {
      const [px, pz] = at(u, v);
      if (side) hill.b.boxC(dv, 0.14, wu, c, px, cy, pz, 0, 0, -tilt);
      else hill.b.boxC(wu, 0.14, dv, c, px, cy, pz, tilt, 0, 0);
    },
  };
}

type Frame = ReturnType<typeof frame>;

/**
 * Pieza sobre una cara: la fachada (front) o el costado que ve la cámara.
 * `along` corre por la cara, `out` sale de ella; `wt` es el ancho por la cara y `dt` lo que sale.
 */
function onFace(f: Frame, house: House, front: boolean, along: number, out: number, wt: number, h: number, dt: number, c: string, y: number, glow = false) {
  const s = house.side ? -1 : 1;
  const [wu, dv, u, v] = front ? [wt, dt, along, house.d / 2 + out] : [dt, wt, s * (house.w / 2 + out), along];
  if (glow) f.lit(wu, h, dv, u, y, v);
  else f.box(wu, h, dv, c, u, y, v);
}

/** Ventana hundida: vidrio al ras, dintel y alféizar que salen, postigos abiertos a los lados. */
function pane(f: Frame, house: House, front: boolean, along: number, y: number, shutter: string, glow: boolean, tall = false) {
  const h = tall ? 0.86 : 0.5;
  onFace(f, house, front, along, 0.02, 0.4, h, 0.05, H.glass, y, glow);
  onFace(f, house, front, along, 0.05, 0.62, 0.1, 0.12, H.trim, y + h + 0.02);
  onFace(f, house, front, along, 0.08, 0.6, 0.07, 0.18, H.trim, y - 0.09);
  for (const s of [-1, 1]) onFace(f, house, front, along + s * 0.32, 0.04, 0.18, h, 0.05, shutter, y);
}

export function house(hill: Hill, hs: House) {
  const f = frame(hill, hs);
  const { w, d, y, floors, wall } = hs;
  const body = floors * FLOOR + 0.2;
  const top = y + body;
  const shutter = choose(hill, H.shutters);
  const door = hs.door ?? (hill.rand() < 0.5 ? -1 : 1);
  const du = door * w * 0.24;

  // Zócalo de piedra, muros, faja entre pisos y cornisa bajo el alero.
  f.box(w + 0.1, 0.32, d + 0.1, H.plinth, 0, y, 0);
  f.box(w, body, d, wall, 0, y, 0);
  for (let i = 1; i < floors; i++) f.box(w + 0.07, 0.08, d + 0.07, shade(wall, 0.9), 0, y + i * FLOOR + 0.12, 0);
  f.box(w + 0.16, 0.12, d + 0.16, H.trim, 0, top - 0.1, 0);
  roof(f, hs, top);

  // Puerta con jamba de piedra, remate en arco, escalón y una maceta.
  f.box(0.76, 1.16, 0.06, H.frame, du, y + 0.14, d / 2 + 0.02);
  f.box(0.52, 0.16, 0.06, H.frame, du, y + 1.3, d / 2 + 0.02);
  f.box(0.54, 0.98, 0.07, choose(hill, H.doors), du, y + 0.14, d / 2 + 0.05);
  f.box(0.9, 0.14, 0.34, H.stone3, du, y, d / 2 + 0.17);
  f.fol(0.26, 0.3, 0.26, T.leaf, du - door * 0.62, y + 0.14, d / 2 + 0.2);
  f.fol(0.2, 0.14, 0.2, choose(hill, H.bougain), du - door * 0.62, y + 0.44, d / 2 + 0.2);

  // Ventanas: al lado de la puerta abajo y repartidas arriba; una por piso en el costado. Una sola se enciende.
  let glow = true;
  const cols = w > 2.3 ? [-w * 0.24, w * 0.24] : [0];
  for (let i = 0; i < floors; i++) {
    const wy = y + i * FLOOR + 0.62;
    const balconyFloor = hs.balcony && i === floors - 1 && floors > 1;
    for (const u of cols) {
      if (i === 0 && Math.abs(u - du) < 0.5) continue;
      if (balconyFloor && Math.abs(u - du) < 0.5) continue;
      if (hs.loggia && i === floors - 1) continue;
      pane(f, hs, true, i === 0 && cols.length === 1 ? -du : u, wy, shutter, glow);
      glow = false;
    }
    if (!(hs.stair && i === 0)) pane(f, hs, false, i % 2 ? d * 0.15 : -d * 0.12, wy, shutter, false);
  }
  if (hs.balcony && floors > 1) balcony(f, hs, du, y + (floors - 1) * FLOOR + 0.3, shutter);
  if (hs.loggia) loggia(f, hs, y + (floors - 1) * FLOOR + 0.3);
  if (hs.stair) outsideStair(f, hs);
  if (hs.chimney) chimney(f, hs, top, door);
  if (floors > 2) quoins(f, hs);
  // Buganvilla que trepa por la esquina de la puerta.
  f.fol(0.5, Math.min(body - 0.4, 1.6), 0.16, choose(hill, H.bougain), du + door * 0.62, y + 0.6, d / 2 + 0.06);
}

function roof(f: Frame, hs: House, top: number) {
  const { w, d, tile } = hs;
  const dark = shade(tile, 0.86);
  if (hs.roof === 'cuatro') {
    // A cuatro aguas, escalonado como el techo de la torre, con remate.
    f.box(w + 0.4, 0.16, d + 0.4, tile, 0, top, 0);
    f.box(w * 0.78, 0.22, d * 0.78, dark, 0, top + 0.16, 0);
    f.box(w * 0.5, 0.22, d * 0.5, tile, 0, top + 0.38, 0);
    f.box(w * 0.22, 0.16, d * 0.22, dark, 0, top + 0.6, 0);
    return;
  }
  if (hs.roof === 'una') {
    // De una sola agua: alto atrás, cae hacia la fachada.
    const tilt = 0.3;
    const rise = d * Math.tan(tilt);
    f.box(w, rise * 0.4, d * 0.6, hs.wall, 0, top, -d * 0.2);
    f.box(w, rise * 0.35, d * 0.25, hs.wall, 0, top + rise * 0.4, -d * 0.375);
    // Dos hileras de teja desde el alero de atrás (-0,1 m) hasta el del frente (+0,4 m).
    const span = d + 0.5;
    for (const k of [-1, 1]) {
      const v = 0.15 + (k * span) / 4;
      f.slab(w + 0.3, span / 2 / Math.cos(tilt) + 0.02, k < 0 ? tile : dark, 0, top + rise * (0.5 - v / d) + 0.08, v, tilt);
    }
    return;
  }
  // A dos aguas: dos hileras de teja por faldón, hastial escalonado y cumbrera.
  const half = d / 2 + 0.3;
  const rise = (d / 2) * Math.tan(PITCH);
  const ridge = top + rise;
  f.box(w, rise * 0.4, d * 0.6, hs.wall, 0, top, 0);
  f.box(w, rise * 0.3, d * 0.3, hs.wall, 0, top + rise * 0.4, 0);
  const len = half / Math.cos(PITCH) / 2;
  for (const s of [1, -1]) {
    for (const k of [0.25, 0.75]) {
      const v = s * half * k;
      f.slab(w + 0.36, len + 0.02, k < 0.5 ? tile : dark, 0, ridge - half * k * Math.tan(PITCH) + 0.08, v, s * PITCH);
    }
  }
  f.box(w + 0.42, 0.12, 0.22, shade(tile, 0.75), 0, ridge + 0.02, 0);
}

/** Balcón del último piso: losa sobre ménsulas, antepecho con jardinera florida y puerta-ventana. */
function balcony(f: Frame, hs: House, u: number, y: number, shutter: string) {
  const v = hs.d / 2;
  f.box(1.3, 0.08, 0.56, H.trim, u, y, v + 0.28);
  for (const s of [-1, 1]) f.box(0.1, 0.16, 0.4, H.trim, u + s * 0.5, y - 0.16, v + 0.2);
  f.box(1.3, 0.3, 0.06, '#3B3F4A', u, y + 0.08, v + 0.54);
  f.box(1.3, 0.06, 0.1, '#3B3F4A', u, y + 0.38, v + 0.54);
  f.fol(1.2, 0.18, 0.2, T.leaf, u, y + 0.44, v + 0.5);
  f.fol(0.9, 0.14, 0.18, T.lavender, u + 0.1, y + 0.6, v + 0.5);
  pane(f, hs, true, u, y + 0.1, shutter, false, true);
}

/** Logia del último piso: tres arcos oscuros entre pilares, bajo el alero. */
function loggia(f: Frame, hs: House, y: number) {
  const span = hs.w * 0.74;
  onFace(f, hs, true, 0, 0.01, span, 0.78, 0.04, '#4A4E5E', y);
  for (const k of [-0.5, -0.17, 0.17, 0.5]) onFace(f, hs, true, k * span, 0.04, 0.14, 0.86, 0.1, H.frame, y);
  for (const k of [-0.33, 0, 0.33]) onFace(f, hs, true, k * span, 0.04, span * 0.22, 0.1, 0.1, H.frame, y + 0.62);
  onFace(f, hs, true, 0, 0.08, span + 0.2, 0.08, 0.2, H.trim, y - 0.06);
}

/** Escalera exterior por el costado que ve la cámara: sube hacia atrás hasta la puerta del piso de arriba. */
function outsideStair(f: Frame, hs: House) {
  const n = 6;
  const run = (hs.d - 0.2) / n;
  for (let i = 0; i < n; i++) {
    onFace(f, hs, false, hs.d / 2 - 0.1 - run * (i + 0.5), 0.32, run, (i + 1) * (FLOOR / n), 0.6, i % 2 ? H.lane2 : H.lane, hs.y);
  }
  onFace(f, hs, false, -hs.d / 2 + 0.1 + run / 2, 0.32, run + 0.04, 0.08, 0.66, H.coping, hs.y + FLOOR);
  onFace(f, hs, false, -hs.d / 2 + 0.45, 0.03, 0.5, 0.92, 0.06, H.doors[0], hs.y + FLOOR + 0.08);
}

/** Chimenea en el faldón de atrás, con su sombrerete. */
function chimney(f: Frame, hs: House, top: number, door: number) {
  const u = -door * hs.w * 0.28;
  const v = -hs.d * 0.22;
  const h = hs.roof === 'dos' ? (hs.d / 2) * Math.tan(PITCH) + 0.55 : 0.95;
  f.box(0.34, h, 0.34, shade(hs.wall, 0.95), u, top, v);
  f.box(0.46, 0.08, 0.46, H.trim, u, top + h, v);
  f.box(0.2, 0.14, 0.2, shade(hs.tile, 0.8), u, top + h + 0.08, v);
}

/** Sillares trabados en la esquina que ve la cámara (casas de tres pisos). */
function quoins(f: Frame, hs: House) {
  const s = hs.side ? -1 : 1;
  const top = hs.y + hs.floors * FLOOR;
  for (let i = 0, y = hs.y + 0.34; y < top - 0.2; i++, y += 0.4) {
    const long = i % 2 === 0;
    f.box(long ? 0.4 : 0.24, 0.34, 0.05, H.stone3, s * (hs.w / 2 - (long ? 0.18 : 0.1)), y, hs.d / 2 + 0.02);
    f.box(0.05, 0.34, long ? 0.24 : 0.4, H.stone3, s * (hs.w / 2 + 0.02), y, hs.d / 2 - (long ? 0.1 : 0.18));
  }
}
