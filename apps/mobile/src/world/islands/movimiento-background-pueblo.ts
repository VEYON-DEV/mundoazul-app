import { type BlockBatch, shade } from '../blocks';
import { C } from '../kit';
import { broadleaf, crags, type Fondo, MID, pane, pine, shrub } from './movimiento-background-parts';

/*
 * Pueblo del valle y su caserío en el cerro: casas de muros claros, cada una
 * con su techo (a cuatro aguas o a dos, con la cumbrera hacia un lado u otro),
 * de uno o dos pisos, con balcón, chimenea o un anexo de techo bajo. Ventanas
 * con dintel, alféizar y postigos; puertas con su escalón. El caserío sube
 * por una escalera de piedra entre bancales sembrados.
 */

/** Alto de cada terraza del pueblo (con su pasto). */
export const T1 = 0.78;
export const T2 = 1.58;
export const T3 = 2.38;

export interface House {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  wall: string;
  roof: string;
  /** Postigos de las ventanas (sin color: el granero no tiene). */
  shutter?: string;
  /** Techo a cuatro aguas o a dos, con la cumbrera a lo largo de x o de z. */
  kind: 'hip' | 'gableX' | 'gableZ';
  tall?: boolean;
  chimney?: boolean;
  balcony?: boolean;
  /** Anexo de techo bajo al costado izquierdo. */
  annex?: boolean;
}

/** Las seis casas del pueblo en terrazas. */
export const VILLAGE: readonly House[] = [
  { x: 2.8, y: T1, z: -10.15, w: 1.9, d: 1.4, wall: '#F4E7CF', roof: '#D2683F', shutter: '#5E8C5A', kind: 'gableX', chimney: true },
  { x: 6.6, y: T1, z: -10.2, w: 2.4, d: 1.5, wall: '#F0DCC0', roof: '#C65A3A', shutter: '#5B8FD8', kind: 'hip', tall: true, balcony: true },
  { x: 12.4, y: T1, z: -10.15, w: 2.0, d: 1.5, wall: '#F6EAD5', roof: '#B9502F', shutter: '#3F8F8A', kind: 'gableZ', annex: true },
  { x: 4.6, y: T2, z: -12.3, w: 2.0, d: 1.4, wall: '#EBD3B0', roof: '#D9714A', shutter: '#8A5A34', kind: 'gableZ', tall: true, balcony: true, chimney: true },
  { x: 10.2, y: T2, z: -12.3, w: 2.6, d: 1.4, wall: '#F4E7CF', roof: '#C65A3A', shutter: '#5E8C5A', kind: 'gableX', chimney: true, annex: true },
  { x: -0.4, y: T1, z: -12.7, w: 1.5, d: 1.5, wall: '#F2E2C8', roof: '#CF6440', shutter: '#5B8FD8', kind: 'hip', tall: true, chimney: true },
];

/** Campanario: en el borde de la segunda terraza, junto al peñasco, se ve desde todo el valle. */
export const BELFRY = [1.6, T2, -13.9] as const;

/** Casas de la última terraza, contra la loma. */
const UPPER: readonly House[] = [
  { x: 7.8, y: T3, z: -13.85, w: 1.8, d: 1.1, wall: '#F6EAD5', roof: '#C65A3A', shutter: '#3F8F8A', kind: 'hip' },
  { x: 12.6, y: T3, z: -13.85, w: 2.0, d: 1.0, wall: '#EBD3B0', roof: '#D2683F', shutter: '#5B8FD8', kind: 'gableX', chimney: true },
];

/** Caserío del cerro: una casa de piedra y un granero de madera sobre el segundo escalón. */
const HAMLET: readonly House[] = [
  { x: -8.6, y: 2.0, z: -9.95, w: 1.4, d: 1.2, wall: '#E3D3B8', roof: '#B8553A', shutter: '#5E8C5A', kind: 'gableZ', chimney: true },
  { x: -10.5, y: 2.0, z: -9.95, w: 1.3, d: 1.1, wall: '#C9A27A', roof: '#9E4B32', kind: 'gableX' },
];

const STONE = '#D9CCB2';
const LINTEL = '#E9DDC6';
const SILL = '#F3EAD6';
const CHIMNEY = '#CDBBA0';
const CROPS = ['#E2C25C', '#7CC05A', '#9B7FD6', '#B8D86A', '#A36A3E'];
const OLIVE = '#8FA868';

/** Ventana que se enciende: (ancho, alto, fondo, x, base, z). */
export type Lamp = (w: number, h: number, d: number, x: number, y: number, z: number) => void;

const storey = (h: House) => (h.tall ? 2.35 : 1.45);

/**
 * Cuerpo de la casa: muros, techo en tres hiladas, puerta, maceta y dos ventanas
 * que se encienden (una al frente y otra al costado, hacia la cámara).
 */
export function shell(b: BlockBatch, lamp: Lamp, h: House) {
  const { x, y, z, w, d, wall, roof } = h;
  const top = y + storey(h);
  const front = z + d / 2;
  b.box(w, storey(h), d, wall, x, y, z);
  if (h.kind === 'hip') {
    b.box(w + 0.3, 0.26, d + 0.3, roof, x, top, z).box(w - 0.2, 0.26, d - 0.2, shade(roof, 1.05), x, top + 0.26, z);
    b.box(Math.max(0.4, w - 0.9), 0.24, Math.max(0.3, d - 0.8), shade(roof, 0.92), x, top + 0.52, z);
  } else {
    // A dos aguas: hiladas que se angostan solo de través y dejan el hastial escalonado.
    const alongX = h.kind === 'gableX';
    const len = (alongX ? w : d) + 0.34;
    const span = (alongX ? d : w) + 0.3;
    [1, 0.64, 0.3].forEach((s, i) => {
      const c = i === 1 ? shade(roof, 1.06) : roof;
      if (alongX) b.box(len, 0.26, span * s, c, x, top + i * 0.26, z);
      else b.box(span * s, 0.26, len, c, x, top + i * 0.26, z);
    });
  }
  b.box(0.42, 0.85, 0.06, C.woodDark, x - w * 0.22, y, front + 0.02);
  b.box(0.3, 0.26, 0.26, '#C8643A', x - w * 0.22 + 0.38, y, front + 0.15).box(0.26, 0.16, 0.22, '#F28AB0', x - w * 0.22 + 0.38, y + 0.26, front + 0.15);
  lamp(0.4, 0.42, 0.04, x + w * 0.2, y + 0.62, front + 0.01);
  lamp(0.04, 0.42, 0.4, x + w / 2 + 0.01, y + 0.62, z);
}

/** Dintel, alféizar y postigos alrededor de una ventana de la cara +z (o +x si `facesX`). */
function frame(f: Fondo, cx: number, y: number, at: number, facesX: boolean, shutter?: string, pw = 0.4, ph = 0.42) {
  const put = (along: number, h: number, out: number, c: string, u: number, yy: number) => {
    if (facesX) f.b.box(out, h, along, c, at + out / 2 - 0.01, yy, u);
    else f.b.box(along, h, out, c, u, yy, at + out / 2 - 0.01);
  };
  put(pw + 0.14, 0.07, 0.1, LINTEL, cx, y + ph);
  put(pw + 0.18, 0.06, 0.14, SILL, cx, y - 0.06);
  if (!shutter) return;
  for (const s of [-1, 1]) put(0.16, ph, 0.05, shutter, cx + s * (pw / 2 + 0.1), y);
}

/** Lo que distingue a cada casa: zócalo, aleros, cumbrera, marcos, puerta, chimenea, balcón y anexo. */
export function trim(f: Fondo, h: House, level: number) {
  const { b } = f;
  const { x, y, z, w, d, wall, roof, shutter } = h;
  const top = y + storey(h);
  const front = z + d / 2;
  const side = x + w / 2;
  // Zócalo de piedra y la sombra bajo el alero.
  b.box(w + 0.08, 0.2, d + 0.08, STONE, x, y, z);
  b.box(w + 0.02, 0.08, d + 0.02, shade(wall, 0.72), x, top - 0.08, z);
  // Borde de las tejas en el alero (frente y costado) y la cumbrera.
  b.box(w + 0.3, 0.05, 0.05, shade(roof, 0.7), x, top - 0.02, front + 0.14).box(0.05, 0.05, d + 0.3, shade(roof, 0.7), side + 0.14, top - 0.02, z);
  const ridge = shade(roof, 0.78);
  if (h.kind === 'gableX') b.box(w + 0.38, 0.08, 0.16, ridge, x, top + 0.78, z);
  else if (h.kind === 'gableZ') b.box(0.16, 0.08, d + 0.38, ridge, x, top + 0.78, z);
  else b.box(0.3, 0.1, 0.3, ridge, x, top + 0.76, z);
  // Ventanuco en el hastial que mira al valle.
  if (h.kind === 'gableX') b.box(0.04, 0.2, 0.22, '#4A3A2C', side + 0.18, top + 0.3, z);
  if (h.kind === 'gableZ') b.box(0.22, 0.2, 0.04, '#4A3A2C', x, top + 0.3, front + 0.18);
  // Marcos de las dos ventanas del cuerpo, jardinera bajo la del frente, dintel y escalón de la puerta.
  frame(f, x + w * 0.2, y + 0.62, front, false, shutter);
  frame(f, z, y + 0.62, side, true, shutter);
  b.box(0.5, 0.12, 0.14, C.woodDark, x + w * 0.2, y + 0.44, front + 0.08);
  f.fol.box(0.44, 0.1, 0.12, '#5FA84C', x + w * 0.2, y + 0.56, front + 0.08).box(0.12, 0.08, 0.1, '#F28AB0', x + w * 0.2 + 0.12, y + 0.64, front + 0.1);
  b.box(0.58, 0.1, 0.1, LINTEL, x - w * 0.22, y + 0.85, front + 0.04).box(0.62, 0.08, 0.26, STONE, x - w * 0.22, y, front + 0.12);
  if (h.tall) upstairs(f, h, level);
  if (h.chimney) {
    const cx = x + w * 0.26;
    const cz = z - d * 0.16;
    b.box(0.3, 0.86, 0.3, CHIMNEY, cx, top + 0.12, cz).box(0.42, 0.08, 0.42, shade(CHIMNEY, 0.9), cx, top + 0.98, cz);
    b.box(0.2, 0.03, 0.2, '#3A2E28', cx, top + 1.06, cz);
  }
  if (h.annex) {
    // Anexo de techo bajo al costado: leñera o taller, con su ventanita.
    const ax = x - w / 2 - 0.42;
    const ad = d * 0.72;
    const az = front - ad / 2;
    b.box(0.84, 1.0, ad, shade(wall, 0.94), ax, y, az);
    b.box(1.0, 0.16, ad + 0.2, roof, ax - 0.04, y + 1.0, az + 0.04).box(0.6, 0.16, ad + 0.2, shade(roof, 1.06), ax + 0.16, y + 1.16, az + 0.04);
    pane(f, level, 0.3, 0.3, 0.04, ax, y + 0.5, front + 0.01);
    frame(f, ax, y + 0.5, front, false, undefined, 0.3, 0.3);
  }
}

/** Segundo piso: ventanas que se encienden con la casa y, si tiene, balcón de madera con flores. */
function upstairs(f: Fondo, h: House, level: number) {
  const { x, y, z, w, d, shutter } = h;
  const front = z + d / 2;
  const side = x + w / 2;
  const up = y + 1.52;
  // En una casa angosta los postigos de las dos ventanas de arriba se pisarían: la de la izquierda va sin ellos.
  pane(f, level, 0.4, h.balcony ? 0.6 : 0.42, 0.04, x - w * 0.22, h.balcony ? y + 1.42 : up, front + 0.01);
  frame(f, x - w * 0.22, h.balcony ? y + 1.42 : up, front, false, w < 1.9 ? undefined : shutter, 0.4, h.balcony ? 0.6 : 0.42);
  pane(f, level, 0.4, 0.42, 0.04, x + w * 0.2, up, front + 0.01);
  frame(f, x + w * 0.2, up, front, false, shutter);
  pane(f, level, 0.04, 0.42, 0.4, side + 0.01, up, z);
  frame(f, z, up, side, true, shutter);
  // Faja entre los pisos.
  f.b.box(w + 0.04, 0.07, d + 0.04, LINTEL, x, y + 1.3, z);
  if (!h.balcony) return;
  const bx = x - w * 0.22;
  f.b.box(0.86, 0.08, 0.4, C.woodDark, bx, y + 1.34, front + 0.2).box(0.86, 0.06, 0.05, C.wood, bx, y + 1.74, front + 0.38);
  for (const s of [-0.4, -0.13, 0.13, 0.4]) f.b.box(0.05, 0.32, 0.05, C.wood, bx + s, y + 1.42, front + 0.38);
  f.fol.box(0.3, 0.12, 0.1, '#5FA84C', bx - 0.2, y + 1.8, front + 0.38).box(0.1, 0.08, 0.08, '#F07C5A', bx - 0.16, y + 1.9, front + 0.39);
}

/** Cuerpo del campanario (como siempre): torre, cornisas, puerta, vanos con campana, techo escalonado y cruz. */
export function belfry(b: BlockBatch, lamp: Lamp) {
  const [x, y, z] = BELFRY;
  b.box(1.5, 4.0, 1.5, '#F4EBDA', x, y, z).box(1.7, 0.2, 1.7, '#E3D3B5', x, y + 2.6, z).box(1.7, 0.22, 1.7, '#E3D3B5', x, y + 4.0, z);
  b.box(0.5, 0.95, 0.06, C.woodDark, x, y, z + 0.77);
  b.box(0.6, 0.85, 0.06, '#4A3A2C', x, y + 3.0, z + 0.77).box(0.06, 0.85, 0.6, '#4A3A2C', x + 0.77, y + 3.0, z);
  b.box(0.36, 0.4, 0.36, '#E0A830', x, y + 3.25, z + 0.5);
  [1.6, 1.2, 0.8, 0.4].forEach((s, i) => b.box(s, 0.3, s, i % 2 ? '#C65A3A' : '#D2683F', x, y + 4.22 + i * 0.3, z));
  b.box(0.08, 0.5, 0.08, '#E0A830', x, y + 5.42, z).box(0.3, 0.08, 0.08, '#E0A830', x, y + 5.7, z);
  lamp(0.42, 0.42, 0.05, x, y + 1.6, z + 0.78);
}

/** Lo que hace del campanario un hito: basamento, pilastras, reloj, marcos de los vanos y otra campana. */
function belfryTrim(f: Fondo) {
  const { b } = f;
  const [x, y, z] = BELFRY;
  b.box(1.76, 0.32, 1.76, STONE, x, y, z);
  for (const [px, pz] of [[0.72, 0.72], [-0.72, 0.72], [0.72, -0.72]] as const) b.box(0.16, 4.0, 0.16, '#E8DCC4', x + px, y, z + pz);
  // Reloj sobre la ventana del frente.
  b.box(0.5, 0.46, 0.04, '#E3D3B5', x, y + 2.1, z + 0.77).box(0.38, 0.36, 0.05, '#FFF6E6', x, y + 2.15, z + 0.78);
  b.box(0.04, 0.15, 0.06, '#3A2E28', x, y + 2.32, z + 0.79).box(0.12, 0.04, 0.06, '#3A2E28', x + 0.05, y + 2.32, z + 0.79);
  frame(f, x, y + 1.6, z + 0.75, false, undefined, 0.42, 0.42);
  // Marcos de los vanos de las campanas y la campana del costado.
  b.box(0.76, 0.1, 0.12, LINTEL, x, y + 3.85, z + 0.78).box(0.12, 0.1, 0.76, LINTEL, x + 0.78, y + 3.85, z);
  b.box(0.76, 0.06, 0.14, SILL, x, y + 2.94, z + 0.79).box(0.14, 0.06, 0.76, SILL, x + 0.79, y + 2.94, z);
  b.box(0.34, 0.38, 0.34, '#D49A28', x + 0.5, y + 3.27, z);
  b.box(0.66, 0.12, 0.08, LINTEL, x, y + 0.95, z + 0.78).box(0.7, 0.1, 0.32, STONE, x, y, z + 0.9);
}

/**
 * Detalle del pueblo y del caserío: marcos y aleros de las casas, campanario,
 * dos casas más contra la loma, el caserío del cerro con sus bancales y la
 * escalera, remates de las terrazas y árboles. `levels`: el nivel con que se
 * enciende cada ventana del cuerpo de las casas (dos por casa).
 */
export function pueblo(f: Fondo, levels: readonly number[]) {
  VILLAGE.forEach((h, i) => trim(f, h, levels[i * 2]!));
  belfryTrim(f);
  [...UPPER, ...HAMLET].forEach((h, i) => {
    const level = levels[i * 3 + 1]!;
    shell(f.b, (w, hh, d, x, y, z) => pane(f, level, w, hh, d, x, y, z), h);
    trim(f, h, level);
  });
  terraceEdges(f);
  hamlet(f);
}

/** Remates de piedra en el borde de las terrazas, contrafuertes, la loma de atrás con sus árboles. */
function terraceEdges(f: Fondo) {
  const { b } = f;
  for (const [x0, z, top] of [[-1.6, -9.0, 0.7], [0.4, -11.2, 1.5], [2.8, -13.2, 2.3]] as const) {
    b.box(15 - x0, 0.09, 0.24, SILL, (x0 + 15) / 2, top, z + 0.06);
  }
  for (const x of [4.4, 9.0, 14.2]) b.box(0.36, 0.66, 0.18, STONE, x, 0, -8.9);
  // Loma: roca asomando en su cara, y olivos y pinos encima (no donde se apoyan las casas).
  crags(f, { top: 3.3, at: -14.2, a: 5, b: 15, facesX: false, below: () => T3, reach: 0.3, skip: (u) => Math.abs(u - 7.8) < 1.1 || Math.abs(u - 12.6) < 1.2 }, MID);
  broadleaf(f, 7.6, 3.3, -14.6, 1.0, OLIVE);
  broadleaf(f, 11.3, 3.3, -14.6, 1.1, '#7FA060');
  pine(f, 6.0, 3.8, -14.6, 1.4, MID);
  pine(f, 9.6, 4.2, -14.55, 1.7, MID, true);
  pine(f, 13.5, 3.9, -14.6, 1.3, MID);
  broadleaf(f, 3.6, T3, -14.3, 1.1, OLIVE);
  broadleaf(f, 14.4, T3, -13.6, 0.9, OLIVE);
  shrub(f, 0.9, T2, -12.1, 0.5, '#5AAE4E');
  shrub(f, 5.9, T2, -11.6, 0.45, '#6DB24C');
}

/** Caserío: bancales sembrados al pie del escalón, sendero, escalera de piedra y pircas. */
function hamlet(f: Fondo) {
  const { b } = f;
  // Tres bancales que suben hacia el escalón, cada uno partido en sembrados distintos.
  [0.78, 0.5, 0.24].forEach((rise, k) => {
    const zc = -9.0 + 0.225 + k * 0.45;
    for (let x = -10.4; x < -7.8; ) {
      const len = Math.min(f.rnd(0.7, 1.2), -7.7 - x);
      const cx = x + len / 2;
      const top = 0.9 + rise + f.rnd(-0.04, 0.04);
      const crop = f.pick(CROPS);
      b.box(len, top - 0.9, 0.45, f.pick(['#CDBFA6', '#C2B497', '#D6CAB2']), cx, 0.9, zc);
      b.box(len - 0.08, 0.08, 0.37, crop, cx, top, zc);
      for (const s of [-1, 1]) f.fol.box(len - 0.16, 0.08, 0.07, shade(crop, s < 0 ? 0.86 : 1.12), cx, top + 0.08, zc + s * 0.1);
      x += len + 0.02;
    }
  });
  // Sendero desde el prado y escalera que sube el escalón hasta las casas.
  b.box(0.55, 0.04, 2.3, '#E6CFA0', -6.9, 0.9, -8.6).box(0.12, 0.26, 1.9, '#CFC3AE', -7.27, 0.9, -8.5);
  for (let k = 0; k < 4; k++) b.box(0.3, 1.1 - k * 0.27, 0.8, C.stone, -7.45 + k * 0.3, 0.9, -9.9);
  b.box(0.36, 0.04, 0.9, '#E6CFA0', -7.78, 2.0, -9.6).box(3.3, 0.04, 0.3, '#E6CFA0', -9.25, 2.0, -9.2);
  // Pirca en el borde del escalón, delante de las casas, y un almiar junto al granero.
  b.box(3.1, 0.22, 0.1, '#CFC3AE', -9.3, 2.0, -9.05);
  b.box(0.42, 0.42, 0.42, '#E6C35C', -9.58, 2.0, -9.55).box(0.26, 0.18, 0.26, '#D8B24E', -9.58, 2.42, -9.55);
}
