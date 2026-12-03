import { C, type Kit } from '../kit';
import { BARK, bosqueLantern, bosqueRoot, litLevel, WISTERIA } from './mente-paisaje';
import { MOSS } from './mente-suelo';

/*
 * El árbol-biblioteca (Leer): un tronco enorme con una sala abierta al frente
 * llena de libros, un balconcito arriba, raíces con musgo, copa violeta con
 * glicinas y farolitos colgando. La estación de la lista del mercado se para
 * en la vereda, frente a la terraza (sus coordenadas viven en stations.ts).
 */

const BOOKS = ['#E5484D', '#3B6FD8', '#F2B233', '#2E9E5B', '#8C6CF0', '#E8643C', '#16A0B8', '#F6EBDD'];
const SHELF = '#5E3A22';
/** Centro del tronco; la sala va de x −2 a 0,4 y de z −9,5 al frente. */
const X = -0.8;
const Z = -9.15;
const FRONT = -7.4;

export function bosqueLibrary(k: Kit) {
  const { b, fol } = k;
  const lit = litLevel(k);
  // Terraza de tablones (su borde queda antes de la vereda de la estación) y piso de la sala.
  for (let i = 0; i < 7; i++) b.box(5.2, 0.22, 0.5, i % 2 ? '#B57E4A' : '#A8723F', -0.4, 0, -4.75 - i * 0.5);
  b.box(2.4, 0.22, 1.5, '#A8723F', X, 0, -8.75);

  // Tronco: dos paredes y el fondo de la sala, dintel y un tronco que se angosta hacia la copa.
  b.box(1.0, 3.0, 3.5, BARK[0]!, X - 1.7, 0, Z).box(1.0, 3.0, 3.5, BARK[1]!, X + 1.7, 0, Z);
  b.box(2.4, 3.0, 1.4, BARK[2]!, X, 0, Z - 1.05);
  b.box(4.4, 1.4, 3.5, BARK[0]!, X, 3.0, Z).box(3.6, 1.4, 2.9, BARK[1]!, X, 4.4, Z - 0.15).box(2.6, 1.3, 2.2, BARK[2]!, X + 0.1, 5.8, Z - 0.25);
  b.box(2.6, 0.6, 0.7, BARK[1]!, X - 2.2, 5.9, Z + 0.2, 0.5).box(2.4, 0.6, 0.7, BARK[0]!, X + 2.1, 6.0, Z - 0.3, -0.4);
  // Arco de la entrada, vetas de la corteza y musgo.
  b.box(0.45, 0.45, 0.3, BARK[0]!, X - 0.98, 2.55, FRONT - 0.15).box(0.45, 0.45, 0.3, BARK[1]!, X + 0.98, 2.55, FRONT - 0.15);
  for (const [dx, y, h] of [[-2.0, 0.3, 2.4], [-1.45, 0.6, 1.8], [1.45, 0.4, 2.2], [2.0, 0.2, 2.0], [-1.9, 3.1, 1.1], [1.6, 3.1, 1.1]] as const) {
    b.box(0.14, h, 0.08, '#6A3F22', X + dx, y, FRONT + 0.02);
  }
  b.box(1.1, 0.4, 0.3, MOSS[0]!, X - 1.7, 0, FRONT + 0.1).box(1.0, 0.3, 0.3, MOSS[1]!, X + 1.7, 0, FRONT + 0.1);
  b.box(4.5, 0.16, 0.55, MOSS[1]!, X, 4.4, FRONT - 0.2);

  // La sala: fondo cálido, estante grande con cuatro repisas, estantes laterales, alfombra y lámpara.
  b.box(2.4, 2.8, 0.05, '#F0C987', X, 0.22, -9.47);
  b.box(2.2, 2.5, 0.32, SHELF, X, 0.22, -9.29);
  for (let row = 0; row < 4; row++) {
    b.box(2.2, 0.05, 0.34, '#7A4E2D', X, 0.29 + row * 0.6, -9.0);
    books(k, X - 1.02, X + 1.02, 0.34 + row * 0.6, -9.0, 'z');
  }
  for (const [wx, face] of [[-1.85, 1], [0.25, -1]] as const) {
    b.box(0.3, 2.0, 1.5, SHELF, wx, 0.22, -8.35);
    for (let row = 0; row < 2; row++) books(k, -9.0, -7.7, 0.6 + row * 0.75, wx + face * 0.27, 'x');
  }
  b.box(1.4, 0.02, 1.2, '#7A5BC4', X, 0.22, -8.3);
  b.box(0.04, 0.5, 0.04, '#4A3A30', -0.4, 2.5, -8.4);
  k.light(0.3, 0.3, 0.3, -0.4, 2.2, -8.4, lit, '#FFD27A');
  // Letrero: libro abierto que brilla sobre la entrada.
  k.pixels(['.PP...PP.', 'PWWP.PWWP', 'PWWWPWWWP', 'PWWWPWWWP', '.PPPPPPP.'], { P: '#8C6CF0', W: '#FFF6D8' }, X, 3.3, FRONT + 0.04, 0.14, 0, lit);

  // Balconcito de lectura sobre el dintel, con su escalera de mano.
  b.box(2.8, 0.16, 0.75, C.wood, X - 0.6, 4.24, FRONT + 0.33);
  for (const dx of [-1.95, -0.6, 0.75]) b.box(0.08, 0.5, 0.08, C.woodDark, X + dx, 4.4, FRONT + 0.66);
  b.box(2.8, 0.06, 0.06, C.wood, X - 0.6, 4.86, FRONT + 0.66);
  for (const dx of [1.45, 1.95]) b.box(0.06, 4.4, 0.06, C.woodDark, X + dx, 0.22, FRONT + 0.06);
  for (let y = 0.6; y < 4.4; y += 0.45) b.box(0.56, 0.05, 0.06, C.wood, X + 1.7, y, FRONT + 0.06);

  // Raíces que bajan del tronco hasta el pasto.
  for (const [from, to] of [
    [[X - 2.2, 0.9, Z - 1.2], [-4.3, -11.2]],
    [[X - 2.2, 1.0, Z + 0.6], [-3.6, -7.6]],
    [[X + 2.2, 1.0, Z + 1.0], [2.5, -7.6]],
    [[X + 2.2, 0.9, Z - 1.0], [2.9, -10.9]],
    [[X - 0.8, 0.8, Z - 1.75], [-2.0, -12.1]],
    [[X + 1.0, 0.8, Z - 1.75], [0.9, -12.0]],
  ] as const) bosqueRoot(k, from, to, 0.55);

  // Copa: violeta y lila con algo de verde, más clara arriba donde le da el sol.
  fol.box(7.0, 1.8, 5.6, '#8E6BDB', X, 6.8, Z + 0.15);
  fol.box(5.2, 1.5, 4.4, '#A98AEC', X + 0.2, 8.6, Z - 0.15);
  fol.box(3.0, 1.0, 2.6, '#CDB8F7', X - 0.1, 10.1, Z - 0.35);
  fol.box(2.6, 1.4, 2.6, '#4FA556', X - 3.8, 6.2, Z + 0.55).box(1.6, 0.8, 1.6, '#6CC05C', X - 3.9, 7.6, Z + 0.4);
  fol.box(2.8, 1.4, 2.6, '#9A78E3', X + 3.8, 6.4, Z - 0.25).box(1.4, 0.7, 1.4, '#CDB8F7', X + 3.6, 7.8, Z - 0.3);
  fol.box(4.4, 0.9, 1.4, '#A98AEC', X, 6.0, Z + 3.15);
  fol.box(4.0, 1.6, 2.4, '#3F9A4E', X + 0.4, 7.4, Z - 2.45);
  // Glicinas que cuelgan del borde de la copa (x, z, desde qué altura, largo).
  for (const [x, z, top, l] of [
    [-2.7, -5.5, 6.0, 1.0], [-1.9, -5.6, 6.0, 0.7], [-0.4, -5.45, 6.0, 1.2], [0.5, -5.7, 6.0, 0.8], [1.2, -5.5, 6.0, 1.1],
    [-5.6, -7.6, 6.2, 1.0], [-4.0, -7.5, 6.2, 0.8], [4.2, -8.3, 6.4, 1.2], [2.0, -8.2, 6.4, 0.9], [2.4, -6.4, 6.8, 1.0],
  ] as const) {
    fol.box(0.2, l, 0.2, k.pick(WISTERIA), x, top - l, z).box(0.14, 0.4, 0.14, k.pick(WISTERIA), x + 0.05, top - l - 0.4, z);
  }
  // Farolitos de la memoria colgando de la copa (x, y, z, color, dónde se cuelgan).
  for (const [x, y, z, color, top] of [
    [-3.5, 4.3, -6.3, '#FFD98A', 6.8], [-2.3, 4.9, -6.1, '#F7C1E4', 6.0], [0.7, 4.6, -6.0, '#FFD98A', 6.0], [1.9, 5.1, -6.7, '#E2D0FF', 6.8], [3.4, 4.5, -8.6, '#FFD98A', 6.4],
  ] as const) bosqueLantern(k, x, y, z, top, color);

  // Con la esfera: guirnalda de farolitos (3) y búho dorado en el balcón (4).
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const [x, y, z] = [X - 2.3 + t * 4.4, 5.75 - Math.sin(t * Math.PI) * 0.5, -5.8];
    k.deco(3).box(0.03, 0.14, 0.03, '#4A3A30', x, y + 0.2, z);
    k.glow(3).box(0.2, 0.24, 0.2, ['#F7B6E0', '#FFD98A', '#D9C2FF', '#A8E6F0'][i % 4]!, x, y, z);
  }
  const owl = k.deco(4);
  owl.box(0.5, 0.55, 0.42, '#FCD34D', X + 0.55, 4.4, FRONT + 0.3).box(0.44, 0.36, 0.4, '#F2B233', X + 0.55, 4.95, FRONT + 0.3);
  for (const sx of [-0.1, 0.1]) owl.box(0.1, 0.1, 0.04, '#FFFFFF', X + 0.55 + sx, 5.05, FRONT + 0.51).box(0.08, 0.12, 0.08, '#F2B233', X + 0.55 + sx * 1.6, 5.3, FRONT + 0.3);
}

/** Una repisa de libros de colores entre a y c, a lo largo de x (lomos hacia +z) o de z (hacia el centro de la sala). */
function books(k: Kit, a: number, c: number, y: number, at: number, axis: 'x' | 'z') {
  for (let p = a; p < c - 0.08; ) {
    const w = 0.08 + k.rand() * 0.07;
    const h = 0.3 + k.rand() * 0.16;
    const col = k.pick(BOOKS);
    if (axis === 'z') k.b.box(w, h, 0.26, col, p + w / 2, y, at);
    else k.b.box(0.24, h, w, col, at, y, p + w / 2);
    p += w + 0.015;
  }
}
