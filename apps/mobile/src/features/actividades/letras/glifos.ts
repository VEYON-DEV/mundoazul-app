/*
 * La forma de cada letra para trazarla con el dedo: letra de imprenta escolar, sobre la pauta de
 * cuatro líneas.
 *
 * Coordenadas: x crece a la derecha, de 0 al `ancho` del glifo; y crece hacia abajo. Las líneas de
 * la pauta son 0 (mayúsculas y astas), 1 (alto de la minúscula), 2 (renglón) y 3 (colas de g, j, p,
 * q, y). La unidad es el alto de una minúscula. Tildes y virgulillas de mayúscula suben hasta -0.5.
 *
 * Cada glifo es una lista de trazos en el orden en que se enseñan. Cada trazo se hace sin levantar
 * el dedo y se compone de segmentos:
 *  - `l`: recta de (x1, y1) a (x2, y2);
 *  - `a`: arco de elipse con centro (cx, cy) y radios (rx, ry), de `desde` a `hasta` en grados.
 *    0° es a la derecha y 90° abajo: si `hasta` es mayor gira como el reloj, si es menor, al revés;
 *  - `p`: polilínea por los puntos dados.
 * Un trazo muy corto (como el punto de la i) se cumple con un toque.
 */

export type Segmento =
  | { t: 'l'; x1: number; y1: number; x2: number; y2: number }
  | { t: 'a'; cx: number; cy: number; rx: number; ry: number; desde: number; hasta: number }
  | { t: 'p'; puntos: readonly (readonly [number, number])[] };
export type Trazo = readonly Segmento[];
export interface Glifo {
  ancho: number;
  trazos: readonly Trazo[];
}

const l = (x1: number, y1: number, x2: number, y2: number): Segmento => ({ t: 'l', x1, y1, x2, y2 });
const a = (cx: number, cy: number, rx: number, ry: number, desde: number, hasta: number): Segmento => ({ t: 'a', cx, cy, rx, ry, desde, hasta });
const p = (...puntos: (readonly [number, number])[]): Segmento => ({ t: 'p', puntos });
const g = (ancho: number, ...trazos: Trazo[]): Glifo => ({ ancho, trazos });

/** Óvalo de minúscula que empieza arriba a la derecha y gira contra el reloj (a, d, g, q). */
const ovalo = () => [a(0.5, 1.5, 0.5, 0.5, 330, -30)];
/** Barriga de b y p: desde el asta, por arriba y la derecha, de vuelta al asta. */
const barriga = [a(0.5, 1.5, 0.5, 0.5, 180, 540)];
/** Puente de n, m, h: sube desde el asta y baja al renglón. */
const puente = (x: number, r: number, bajaHasta = 2) => [a(x + r, 1.5, r, 0.5, 180, 360), l(x + 2 * r, 1.5, x + 2 * r, bajaHasta)];
const punto = (x: number) => [l(x, 0.45, x, 0.55)];

const MINUSCULAS: Record<string, Glifo> = {
  a: g(1, ovalo(), [l(1, 1, 1, 2)]),
  b: g(1, [l(0, 0, 0, 2)], barriga),
  c: g(0.9, [a(0.5, 1.5, 0.5, 0.5, 320, 40)]),
  d: g(1, ovalo(), [l(1, 0, 1, 2)]),
  e: g(1, [l(0, 1.5, 1, 1.5), a(0.5, 1.5, 0.5, 0.5, 0, -320)]),
  f: g(0.9, [a(0.6, 0.45, 0.3, 0.45, 330, 180), l(0.3, 0.45, 0.3, 2)], [l(0, 1, 0.65, 1)]),
  g: g(1, ovalo(), [l(1, 1, 1, 2.6), a(0.55, 2.6, 0.45, 0.4, 0, 160)]),
  h: g(1, [l(0, 0, 0, 2)], puente(0, 0.5)),
  i: g(0.2, [l(0.1, 1, 0.1, 2)], punto(0.1)),
  j: g(0.6, [l(0.5, 1, 0.5, 2.6), a(0.25, 2.6, 0.25, 0.4, 0, 150)], punto(0.5)),
  k: g(0.9, [l(0, 0, 0, 2)], [l(0.85, 1, 0.05, 1.55), l(0.05, 1.55, 0.9, 2)]),
  l: g(0.2, [l(0.1, 0, 0.1, 2)]),
  m: g(1.4, [l(0, 1, 0, 2)], puente(0, 0.35), puente(0.7, 0.35)),
  n: g(1, [l(0, 1, 0, 2)], puente(0, 0.5)),
  o: g(1, [a(0.5, 1.5, 0.5, 0.5, 300, -60)]),
  p: g(1, [l(0, 1, 0, 3)], barriga),
  q: g(1, ovalo(), [l(1, 1, 1, 3)]),
  r: g(0.7, [l(0, 1, 0, 2)], [a(0.45, 1.5, 0.45, 0.5, 180, 300)]),
  s: g(0.85, [a(0.45, 1.25, 0.38, 0.25, 340, 90), a(0.45, 1.75, 0.4, 0.25, 270, 520)]),
  t: g(0.8, [l(0.3, 0.3, 0.3, 1.8), a(0.55, 1.8, 0.25, 0.2, 180, 20)], [l(0, 1, 0.65, 1)]),
  u: g(1, [l(0, 1, 0, 1.5), a(0.5, 1.5, 0.5, 0.5, 180, 0)], [l(1, 1, 1, 2)]),
  v: g(1, [l(0, 1, 0.5, 2), l(0.5, 2, 1, 1)]),
  w: g(1.5, [p([0, 1], [0.375, 2], [0.75, 1.2], [1.125, 2], [1.5, 1])]),
  x: g(0.9, [l(0, 1, 0.9, 2)], [l(0.9, 1, 0, 2)]),
  y: g(1, [l(0, 1, 0.5, 2)], [l(1, 1, 0.25, 3)]),
  z: g(0.9, [p([0, 1], [0.9, 1], [0, 2], [0.9, 2])]),
};

/** Lomo de B, P y R: del asta a la derecha, la curva, y de vuelta al asta. */
const lomo = (arriba: number, x = 0.6, rx = 0.45) => [l(0, arriba, x, arriba), a(x, arriba + 0.5, rx, 0.5, 270, 450), l(x, arriba + 1, 0, arriba + 1)];

const MAYUSCULAS: Record<string, Glifo> = {
  A: g(1.4, [l(0.7, 0, 0, 2)], [l(0.7, 0, 1.4, 2)], [l(0.3, 1.3, 1.1, 1.3)]),
  B: g(1.1, [l(0, 0, 0, 2)], lomo(0), lomo(1, 0.65)),
  C: g(1.6, [a(0.9, 1, 0.9, 1, 315, 45)]),
  D: g(1.4, [l(0, 0, 0, 2)], [l(0, 0, 0.5, 0), a(0.5, 1, 0.9, 1, 270, 450), l(0.5, 2, 0, 2)]),
  E: g(1.1, [l(0, 0, 0, 2)], [l(0, 0, 1.1, 0)], [l(0, 1, 0.9, 1)], [l(0, 2, 1.1, 2)]),
  F: g(1.1, [l(0, 0, 0, 2)], [l(0, 0, 1.1, 0)], [l(0, 1, 0.9, 1)]),
  G: g(1.8, [a(0.9, 1, 0.9, 1, 315, 0)], [l(1.1, 1.1, 1.8, 1.1)]),
  H: g(1.3, [l(0, 0, 0, 2)], [l(1.3, 0, 1.3, 2)], [l(0, 1, 1.3, 1)]),
  I: g(0.2, [l(0.1, 0, 0.1, 2)]),
  J: g(1, [l(0.9, 0, 0.9, 1.5), a(0.5, 1.5, 0.4, 0.5, 0, 160)]),
  K: g(1.2, [l(0, 0, 0, 2)], [l(1.1, 0, 0.05, 1.1), l(0.05, 1.1, 1.2, 2)]),
  L: g(1, [l(0, 0, 0, 2), l(0, 2, 1, 2)]),
  M: g(1.6, [l(0, 0, 0, 2)], [p([0, 0], [0.8, 1.3], [1.6, 0]), l(1.6, 0, 1.6, 2)]),
  N: g(1.3, [l(0, 0, 0, 2)], [l(0, 0, 1.3, 2), l(1.3, 2, 1.3, 0)]),
  O: g(1.8, [a(0.9, 1, 0.9, 1, 300, -60)]),
  P: g(1.1, [l(0, 0, 0, 2)], lomo(0)),
  Q: g(1.8, [a(0.9, 1, 0.9, 1, 300, -60)], [l(1.1, 1.5, 1.7, 2.1)]),
  R: g(1.1, [l(0, 0, 0, 2)], lomo(0), [l(0.5, 1, 1.1, 2)]),
  S: g(1.2, [a(0.6, 0.5, 0.55, 0.5, 340, 90), a(0.6, 1.5, 0.6, 0.5, 270, 520)]),
  T: g(1.3, [l(0, 0, 1.3, 0)], [l(0.65, 0, 0.65, 2)]),
  U: g(1.3, [l(0, 0, 0, 1.35), a(0.65, 1.35, 0.65, 0.65, 180, 0), l(1.3, 1.35, 1.3, 0)]),
  V: g(1.4, [l(0, 0, 0.7, 2), l(0.7, 2, 1.4, 0)]),
  W: g(2, [p([0, 0], [0.5, 2], [1, 0.6], [1.5, 2], [2, 0])]),
  X: g(1.3, [l(0, 0, 1.3, 2)], [l(1.3, 0, 0, 2)]),
  Y: g(1.3, [l(0, 0, 0.65, 1)], [l(1.3, 0, 0.65, 1), l(0.65, 1, 0.65, 2)]),
  Z: g(1.3, [p([0, 0], [1.3, 0], [0, 2], [1.3, 2])]),
};

/** Tilde aguda sobre el centro del glifo: baja de derecha a izquierda. */
function conTilde(base: Glifo, mayuscula: boolean): Glifo {
  const c = base.ancho / 2;
  // En letras angostas (i, I) la tilde se acorta para no salirse de su ancho.
  const d = Math.min(0.15, c);
  const [arriba, abajo] = mayuscula ? [-0.5, -0.12] : [0.3, 0.8];
  // La i pierde su punto: la tilde ocupa su lugar.
  const trazos = base === MINUSCULAS.i ? base.trazos.slice(0, 1) : base.trazos;
  return g(base.ancho, ...trazos, [l(c + d, arriba, c - d * 0.7, abajo)]);
}

/** Virgulilla de la ñ: una onda corta de izquierda a derecha. */
function conVirgulilla(base: Glifo, mayuscula: boolean): Glifo {
  const y = mayuscula ? -0.3 : 0.62;
  const w = base.ancho;
  return g(w, ...base.trazos, [p([0.1 * w, y + 0.08], [0.3 * w, y - 0.08], [0.55 * w, y + 0.06], [0.75 * w, y + 0.12], [0.9 * w, y - 0.05])]);
}

export const GLIFOS: Readonly<Record<string, Glifo>> = {
  ...MINUSCULAS,
  ...MAYUSCULAS,
  á: conTilde(MINUSCULAS.a!, false),
  é: conTilde(MINUSCULAS.e!, false),
  í: conTilde(MINUSCULAS.i!, false),
  ó: conTilde(MINUSCULAS.o!, false),
  ú: conTilde(MINUSCULAS.u!, false),
  Á: conTilde(MAYUSCULAS.A!, true),
  É: conTilde(MAYUSCULAS.E!, true),
  Í: conTilde(MAYUSCULAS.I!, true),
  Ó: conTilde(MAYUSCULAS.O!, true),
  Ú: conTilde(MAYUSCULAS.U!, true),
  ñ: conVirgulilla(MINUSCULAS.n!, false),
  Ñ: conVirgulilla(MAYUSCULAS.N!, true),
};

/** El glifo de un carácter, o `undefined` si no se traza (espacios, signos, letras extranjeras). */
export const glifoDe = (caracter: string): Glifo | undefined => GLIFOS[caracter];
