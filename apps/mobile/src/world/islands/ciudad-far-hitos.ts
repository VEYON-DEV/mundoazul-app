import { type Far, Frame } from './ciudad-far-base';

/*
 * Lo que da carácter al pueblo de enfrente: la iglesia de dos torres sobre la
 * plaza, la capilla blanca en lo alto del cerro, la pileta, los árboles de
 * cada lugar (cipreses, molles, eucaliptos, frutales), las rocas y los botes.
 */

const PIEDRA = '#B9A486';
const OCRE = '#F0D59B';
const CAL = '#FFFBF2';
const TEJA = '#C2461F';
const OSCURO = '#3A2E28';
const ORO = '#E2B13C';

/** Iglesia de dos torres con campanarios, frontón, nave de teja y cúpula. Su frente mira a `r`. */
export function iglesia(f: Far, x: number, y: number, z: number, r: number) {
  const F = new Frame(f, x, y, z, r);
  // Atrio de piedra y escalinata.
  F.box(4.4, 0.18, 1.3, PIEDRA, 0, 0, 0.75).box(2.0, 0.09, 0.4, '#D8C7A6', 0, 0.18, 1.2);
  // Nave y su tejado; cúpula sobre el crucero.
  F.box(2.3, 2.7, 4.4, OCRE, 0, 0, -2.2).ridge(4.5, 1.38, TEJA, 0, 2.6, -2.25, false);
  F.box(1.3, 0.55, 1.3, CAL, 0, 3.45, -3.3).box(1.0, 0.5, 1.0, '#E9E2D2', 0, 4.0, -3.3);
  F.box(0.6, 0.35, 0.6, '#5C8FC9', 0, 4.5, -3.3).fine(0.06, 0.45, 0.06, ORO, 0, 4.85, -3.3);
  for (const s of [-1, 1]) F.fine(0.05, 0.5, 2.6, OSCURO, s * 1.17, 1.4, -2.5);
  // Fachada con frontón escalonado, portada clara y ventana del coro.
  F.box(3.4, 3.3, 0.5, OCRE, 0, 0, 0.0).box(3.6, 0.14, 0.6, CAL, 0, 3.3, 0.0);
  F.box(1.9, 0.5, 0.45, OCRE, 0, 3.44, 0.0).box(1.0, 0.42, 0.45, OCRE, 0, 3.94, 0.0).fine(0.07, 0.5, 0.07, ORO, 0, 4.36, 0.0).fine(0.32, 0.07, 0.07, ORO, 0, 4.66, 0.0);
  F.fine(1.1, 2.05, 0.05, CAL, 0, 0, 0.27).fine(0.72, 1.3, 0.06, '#6B3F22', 0, 0, 0.3).fine(0.5, 0.18, 0.06, '#6B3F22', 0, 1.3, 0.3);
  F.fine(0.6, 0.6, 0.04, CAL, 0, 2.25, 0.27).glow(0.4, 0.4, 0.05, '#FFD98A', 0, 2.35, 0.29);
  // Dos torres con su cornisa, campanario abierto en las cuatro caras y remate de azulejo.
  for (const s of [-1, 1]) {
    const tx = s * 1.55;
    F.box(1.05, 4.5, 1.05, OCRE, tx, 0, 0.05).box(1.2, 0.12, 1.2, CAL, tx, 3.2, 0.05);
    F.fine(0.42, 0.62, 1.09, OSCURO, tx, 3.5, 0.05).fine(1.09, 0.62, 0.42, OSCURO, tx, 3.5, 0.05);
    F.fine(0.2, 0.22, 0.2, ORO, tx, 3.62, 0.05);
    F.box(1.22, 0.12, 1.22, CAL, tx, 4.5, 0.05).box(0.78, 0.42, 0.78, OCRE, tx, 4.62, 0.05).box(0.5, 0.3, 0.5, '#5C8FC9', tx, 5.04, 0.05);
    F.fine(0.06, 0.42, 0.06, ORO, tx, 5.34, 0.05).fine(0.24, 0.06, 0.06, ORO, tx, 5.58, 0.05);
    F.fine(0.32, 0.5, 0.04, OSCURO, tx, 1.6, 0.6);
  }
}

/** Capilla blanca con espadaña y cruz, para lo alto del cerro. */
export function capilla(f: Far, x: number, y: number, z: number, r: number) {
  const F = new Frame(f, x, y, z, r);
  F.box(2.2, 0.2, 2.9, PIEDRA, 0, -0.1, -0.5);
  F.box(1.4, 1.5, 2.3, CAL, 0, 0, -0.6).ridge(2.4, 0.92, TEJA, 0, 1.45, -0.6, false);
  // Espadaña: muro del frente que sube con su campana y la cruz.
  F.box(1.1, 0.9, 0.22, CAL, 0, 1.5, 0.52).box(0.6, 0.45, 0.22, CAL, 0, 2.4, 0.52).fine(0.28, 0.3, 0.24, OSCURO, 0, 2.48, 0.52);
  F.fine(0.06, 0.5, 0.06, '#6B5A4A', 0, 2.85, 0.52).fine(0.28, 0.06, 0.06, '#6B5A4A', 0, 3.15, 0.52);
  F.fine(0.42, 0.78, 0.05, '#6B3F22', 0, 0, 0.55);
  // Cruz grande del mirador, a un lado.
  F.box(0.12, 1.9, 0.12, '#7A5A3E', 1.35, -0.1, 0.4).box(0.7, 0.12, 0.12, '#7A5A3E', 1.35, 1.35, 0.4);
}

/** Pileta de piedra con su taza y el chorro. */
export function pileta(f: Far, x: number, y: number, z: number) {
  f.box(1.25, 0.32, 1.25, PIEDRA, x, y, z).box(1.0, 0.06, 1.0, '#5DB4E6', x, y + 0.3, z);
  f.box(0.22, 0.55, 0.22, '#D8C7A6', x, y + 0.3, z).box(0.55, 0.1, 0.55, '#D8C7A6', x, y + 0.8, z).fine(0.12, 0.25, 0.12, '#BFE6F5', x, y + 0.9, z);
}

export type Arbol = 'cipres' | 'molle' | 'eucalipto' | 'frutal' | 'sauce';

/** Árboles con siluetas distintas: columna, copa ancha, alto y ralo, chico redondo, colgante. */
export function arbol(f: Far, kind: Arbol, x: number, y: number, z: number, s = 1) {
  const g = f.rnd(-0.06, 0.06);
  switch (kind) {
    case 'cipres':
      f.box(0.14 * s, 0.3 * s, 0.14 * s, '#6E4A2E', x, y, z).box(0.5 * s, 1.4 * s, 0.5 * s, '#5F893B', x, y + 0.25 * s, z);
      f.box(0.34 * s, 0.6 * s, 0.34 * s, '#8DA93F', x, y + 1.6 * s, z).box(0.16 * s, 0.3 * s, 0.16 * s, '#BAC958', x, y + 2.15 * s, z);
      break;
    case 'molle':
      f.box(0.18 * s, 0.6 * s, 0.18 * s, '#6E4A2E', x, y, z).box(1.35 * s, 0.55 * s, 1.15 * s, '#5E9A4E', x + g, y + 0.55 * s, z);
      f.box(0.9 * s, 0.38 * s, 0.85 * s, '#6FA957', x - g, y + 1.08 * s, z + g).box(0.5 * s, 0.2 * s, 0.5 * s, '#7DB862', x, y + 1.42 * s, z);
      // Dos ramas que sobresalen rompen el perfil cuadrado de la copa.
      f.box(0.62 * s, 0.45 * s, 0.6 * s, '#92AF57', x - s * 0.52, y + 0.72 * s, z + 0.18 * s);
      f.box(0.46 * s, 0.28 * s, 0.54 * s, '#AEC35F', x + s * 0.35, y + 1.18 * s, z + 0.28 * s);
      break;
    case 'eucalipto':
      f.box(0.14 * s, 1.3 * s, 0.14 * s, '#B8AE9A', x, y, z).box(0.8 * s, 1.2 * s, 0.75 * s, '#5F8C6E', x + g, y + 1.1 * s, z);
      f.box(0.5 * s, 0.6 * s, 0.5 * s, '#6E9A7B', x, y + 2.25 * s, z - g);
      break;
    case 'frutal':
      f.box(0.12 * s, 0.4 * s, 0.12 * s, '#6E4A2E', x, y, z).box(0.75 * s, 0.6 * s, 0.75 * s, '#4F8F45', x, y + 0.38 * s, z);
      f.fine(0.12 * s, 0.12 * s, 0.12 * s, f.pick(['#F29A2E', '#E5484D', '#F2C14E']), x + 0.3 * s, y + 0.62 * s, z + 0.3 * s);
      break;
    case 'sauce':
      f.box(0.16 * s, 0.7 * s, 0.16 * s, '#6E4A2E', x, y, z).box(1.1 * s, 0.9 * s, 1.1 * s, '#86B85C', x, y + 0.45 * s, z);
      f.box(0.7 * s, 0.4 * s, 0.7 * s, '#97C46A', x, y + 1.35 * s, z);
      break;
  }
}

/** Roca de caras sueltas (una caja girada en los tres ejes). */
export function roca(f: Far, x: number, y: number, z: number, s: number, c = '#8E8A82') {
  f.boxC(s, s * f.rnd(0.6, 0.95), s * f.rnd(0.7, 1.1), c, x, y, z, f.rnd(-0.5, 0.5), f.rnd(0, Math.PI), f.rnd(-0.5, 0.5));
}

/** Bote de remos amarrado (casco, banco y franja). */
export function bote(f: Far, x: number, z: number, r: number, c: string) {
  const F = new Frame(f, x, -0.05, z, r);
  F.box(0.55, 0.22, 1.35, c, 0, 0, 0).fine(0.58, 0.06, 1.38, '#FFFFFF', 0, 0.16, 0).fine(0.5, 0.05, 0.18, '#8A5A33', 0, 0.18, 0.1);
}
