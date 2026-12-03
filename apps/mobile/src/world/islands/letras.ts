import { C, type IslandLayout, type Kit, place, PORTAL_AT, type Pt, VIEW } from '../kit';
import { stationsOf } from '../stations';

/*
 * Reino de las Letras: una plaza de losas claras entre tres lugares para aprender a leer y
 * escribir. Al fondo, el castillo-biblioteca (Aprender letras) y el faro dorado; a la izquierda,
 * la pizarra grande con su banca de vecinos que leen (Escribir con el dedo); a la derecha, la
 * mesa del cuaderno gigante con su lápiz (Mi nombre). Cerca de la cámara, los cinco bloques de
 * las vocales y la pila de libros. Lo alto queda atrás y las veredas quedan libres.
 */

const FACE = Math.atan2(VIEW.x, VIEW.z);
const HEART = [0.6, 1.0, -2.4] as const;
const HUB: Pt = [1.8, 1.4];
const LOSA = ['#EFE3C6', '#E3D4B2', '#F4EBD3', '#DCCBA6'];
const DORADO = '#E8B04A';
const PIZARRA = '#2F5A46';
const TIZA = '#F4F1E6';

/** Letras de 3×5 para los bloques y la pizarra. */
const LETRA: Record<string, readonly string[]> = {
  A: ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'],
  E: ['XXX', 'X..', 'XX.', 'X..', 'XXX'],
  I: ['XXX', '.X.', '.X.', '.X.', 'XXX'],
  O: ['.X.', 'X.X', 'X.X', 'X.X', '.X.'],
  U: ['X.X', 'X.X', 'X.X', 'X.X', 'XXX'],
  a: ['...', 'XX.', '..X', 'XXX', 'XXX'],
  m: ['...', 'XX.', 'XXX', 'X.X', 'X.X'],
};

export function conocimiento(k: Kit): IslandLayout {
  const { b } = k;
  k.base('#8FCF86', '#82C27A');

  const route: Pt[] = [[8.0, 8.8], [4.8, 4.9], HUB];
  vereda(k, [[PORTAL_AT.x, PORTAL_AT.z - 0.6], ...route]);
  for (const s of stationsOf('conocimiento', HEART)) vereda(k, [HUB, ...s.path]);

  // La plaza: losas claras con un borde dorado y la Esfera al centro.
  k.tiles(0.8, -1.4, 7.2, 5.2, '#EADBB8', '#E0CDA4', 1);
  for (const [x, z, w, d] of [[0.8, 1.25, 7.4, 0.12], [0.8, -4.05, 7.4, 0.12], [-2.85, -1.4, 0.12, 5.4], [4.45, -1.4, 0.12, 5.4]] as const) b.box(w, 0.06, d, DORADO, x, 0, z);

  // Aprender letras: el castillo-biblioteca con «Aa» sobre la puerta.
  castillo(k, 6.2, -8.4);
  k.pixels([...LETRA.A!.map((f, j) => `${f}.${LETRA.a![j]}`)], { X: TIZA }, 6.2, 3.55, -6.32, 0.13, 0, undefined, 0.06);
  b.box(1.3, 0.85, 0.05, PIZARRA, 6.2, 3.42, -6.37);

  // El faro dorado: su luz se prende con la Esfera.
  for (let i = 0; i < 8; i++) b.box(1.7 - i * 0.08, 0.8, 1.7 - i * 0.08, i % 2 ? C.white : DORADO, -3.4, i * 0.8, -6.2);
  b.box(1.2, 0.1, 1.2, C.metal, -3.4, 6.4, -6.2);
  k.light(0.9, 0.9, 0.9, -3.4, 6.5, -6.2, 1, '#FFF1B8');
  b.box(1.5, 0.3, 1.5, DORADO, -3.4, 7.4, -6.2).box(0.7, 0.5, 0.7, DORADO, -3.4, 7.7, -6.2);

  // Escribir con el dedo: la pizarra grande y su banca de vecinos que leen.
  pizarraGrande(k, -7.4, 0.2, FACE);
  b.box(1.4, 0.22, 0.46, C.wood, -6.0, 0, 3.2, FACE).box(1.46, 0.04, 0.5, '#F6EBDD', -6.0, 0.22, 3.2, FACE);
  const asiento = place(-6.0, 3.2, FACE);
  for (const [lx, senior] of [[-0.34, true], [0.34, false]] as const) {
    const [x, z] = asiento(lx, 0);
    k.npc(x, z, FACE, 'read', senior, { hand: 'libro' }).root.position.y = 0.22;
  }

  // Mi nombre: la mesa con el cuaderno gigante abierto y su lápiz.
  mesaDelNombre(k, 9.6, -0.8, FACE);

  // Las cinco vocales en bloques, cerca de la cámara.
  const colores = ['#E5484D', DORADO, '#3B6FD8', '#2E9E5B', '#8C6CF0'];
  (['A', 'E', 'I', 'O', 'U'] as const).forEach((v, i) => {
    const [x, z] = [-7.6 + i * 1.55, 7.2 + Math.sin(i * 0.9) * 0.5];
    const r = FACE + (i - 2) * 0.12;
    b.box(1.0, 1.0, 1.0, colores[i]!, x, 0, z, r);
    const [fx, fz] = place(x, z, r)(0, 0.51);
    k.pixels(LETRA[v]!, { X: C.white }, fx, 0.22, fz, 0.13, r, undefined, 0.04);
  });

  // La pila de libros gigantes.
  ['#E5484D', '#3B6FD8', '#2E9E5B', DORADO].forEach((c, i) => {
    b.box(2.6 - i * 0.2, 0.55, 1.8 - i * 0.1, c, -10.0, i * 0.55, -3.6, i * 0.25);
    b.box(2.42 - i * 0.2, 0.4, 1.84 - i * 0.1, C.white, -10.08, i * 0.55 + 0.08, -3.6, i * 0.25);
  });

  // Faroles de la plaza, canteros que llegan con la Esfera y árboles en el borde.
  for (const [x, z] of [[-2.6, 1.0], [4.2, 1.0], [-2.6, -3.8], [4.2, -3.8]] as const) k.lamp(x, z);
  k.flowerBed(-1.2, 3.4, 1.8, 0.6, 2);
  k.flowerBed(5.6, 3.2, 1.6, 0.6, 2);
  k.bloom(4);
  for (const [x, z] of [[-13, -9], [-12.6, 8.5], [-1.8, 11.6], [12.6, 5.4], [12.6, 10.6], [0.6, -12.6], [-8.6, -12.4], [12.4, -6.2]] as const) k.tree(x, z, 2.2);
  k.walker([[3.0, 4.0], [6.6, 7.4]], 0.45, 0.3, true);

  return { heart: HEART, insideDist: 27, route, orb: [0.8, -1.6] };
}

/** Vereda de losas a lo largo de una polilínea. */
function vereda(k: Kit, pts: readonly Pt[]) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, c] = [pts[i]!, pts[i + 1]!];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const ry = Math.atan2(c[0] - a[0], c[1] - a[1]);
    const at = place(a[0], a[1], ry);
    for (let s = i === 0 ? 0 : 0.45, fila = 0; s <= len; s += 0.6, fila++) {
      for (const lx of [-0.33, 0.33]) {
        const [x, z] = at(lx + (fila % 2) * 0.12 - 0.06, s);
        k.b.box(0.56 + k.rand() * 0.08, 0.04 + k.rand() * 0.016, 0.52, k.pick(LOSA), x, 0, z, ry + (k.rand() - 0.5) * 0.14);
      }
    }
  }
}

/** El castillo-biblioteca: cuerpo, almenas, dos torres doradas y ventanas que se encienden. */
function castillo(k: Kit, x: number, z: number) {
  const { b } = k;
  b.box(5, 3.2, 4, '#E9E2D0', x, 0, z).box(1.2, 1.8, 0.1, '#7A4E2D', x, 0, z + 2.02);
  for (let i = 0; i < 5; i++) b.box(0.5, 0.4, 0.5, '#E9E2D0', x - 2.25 + i * 1.125, 3.2, z + 1.75);
  for (const dx of [-2.6, 2.6]) {
    b.box(1.5, 5, 1.5, '#DCD3BE', x + dx, 0, z + 1.6);
    [1.5, 1.1, 0.7, 0.3].forEach((w, i) => b.box(w, 0.5, w, DORADO, x + dx, 5 + i * 0.5, z + 1.6));
    k.light(0.6, 0.4, 0.05, x + dx, 3.6, z + 2.37, 1, '#FFE08A');
  }
  for (const dx of [-1.4, 1.4]) k.light(0.5, 0.7, 0.05, x + dx, 1.4, z + 2.03, 2, '#FFE08A');
}

/** La pizarra grande sobre dos patas, con «Aa» y «ma» escritos con tiza. */
function pizarraGrande(k: Kit, x: number, z: number, r: number) {
  const { b } = k;
  const at = place(x, z, r);
  for (const lx of [-1.3, 1.3]) {
    const [px, pz] = at(lx, 0);
    b.box(0.16, 2.9, 0.16, '#8E5D35', px, 0, pz, r);
  }
  const [cx, cz] = at(0, 0.1);
  b.box(2.9, 1.7, 0.1, DORADO, cx, 1.05, cz, r);
  const [tx, tz] = at(0, 0.16);
  b.box(2.66, 1.46, 0.06, PIZARRA, tx, 1.17, tz, r);
  const [rx, rz] = at(0, 0.3);
  b.box(2.2, 0.08, 0.24, '#C98F12', rx, 1.0, rz, r);
  const junta = (a: string, c: string) => LETRA[a]!.map((f, j) => `${f}.${LETRA[c]![j]}`);
  for (const [lx, a, c] of [[-0.68, 'A', 'a'], [0.68, 'm', 'a']] as const) {
    const [px, pz] = at(lx, 0.2);
    k.pixels(junta(a, c), { X: TIZA }, px, 1.55, pz, 0.12, r, undefined, 0.04);
  }
}

/** La mesa del nombre: un cuaderno gigante abierto, renglones azules y un lápiz amarillo. */
function mesaDelNombre(k: Kit, x: number, z: number, r: number) {
  const { b } = k;
  const at = place(x, z, r);
  for (const [lx, lz] of [[-1.1, -0.6], [1.1, -0.6], [-1.1, 0.6], [1.1, 0.6]] as const) {
    const [px, pz] = at(lx, lz);
    b.box(0.16, 0.9, 0.16, '#8E5D35', px, 0, pz, r);
  }
  const [cx, cz] = at(0, 0);
  b.box(2.6, 0.14, 1.6, '#B9814E', cx, 0.9, cz, r);
  for (const lado of [-1, 1]) {
    const [hx, hz] = at(lado * 0.6, 0);
    b.box(1.12, 0.08, 1.3, C.white, hx, 1.04, hz, r + lado * 0.04);
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = at(lado * 0.6, -0.42 + i * 0.28);
      b.box(0.9, 0.02, 0.04, '#8FB4E8', lx, 1.12, lz, r);
    }
  }
  const [px, pz] = at(0.9, 0.95);
  b.box(0.16, 0.16, 1.4, '#F2B233', px, 1.0, pz, r + 0.6);
}
