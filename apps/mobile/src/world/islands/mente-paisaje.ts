import { C, type Kit } from '../kit';
import { FALL_X, groundAt, MESA_FRONT, menteCastle, TERRACE_TOP } from './mente-background-castle';
import { farTree, type Species, species } from './mente-background-forest';
import { createFar, type Far, finishFar, pickR, veil } from './mente-background-kit';
import { type Cell, FRONT, menteRelief } from './mente-background-relief';
import { MOSS } from './mente-suelo';

/*
 * Plantas y lejanía del Bosque de la Mente: árboles de copa violeta o verde
 * con glicinas colgando, helechos, lavanda, raíces con musgo, farolitos
 * colgantes, luciérnagas y, al fondo, la ladera con su bosque y el castillo.
 * Lo cercano va a las mallas por isla del kit; el detalle de la lejanía, a
 * mallas propias (mente-background-*), sin luces propias.
 */

export type Canopy = 'violeta' | 'verde';

const CANOPY: Record<Canopy, readonly [string, string, string]> = {
  violeta: ['#8E6BDB', '#A98AEC', '#CDB8F7'],
  verde: ['#3F9A4E', '#58B35A', '#86CF6B'],
};
export const WISTERIA = ['#B08AF0', '#C7A5F6', '#9C79E6'];
export const BARK = ['#86562F', '#7A4B29', '#94633A'];
const FERN = ['#4E9A3E', '#63B04A', '#3F8A3A'];
const LAVENDER = ['#9B7BE8', '#B597F0', '#8463D6'];
const FIREFLY = '#FFF1A1';
const RIDGE = ['#D8CDB6', '#CBBFA6', '#BFB298'];
const HAZE = ['#3F9A4E', '#58B35A', '#4C8F3E', '#6E9E3E'];
/** Castillito sobre el cerro más alto del fondo (al que apunta el catalejo del mirador). */
export const CASTLE = [-12.8, 4.56, -13.4] as const;

/** Nivel de lo que brilla desde el comienzo: en una isla dormida no se enciende nada (−1). */
export const litLevel = (k: Kit) => (k.autoLevel() < 0 ? -1 : 0);

/** Árbol del bosque: tronco con raíces al ras y copa grande en capas (se mece con el viento). */
export function bosqueTree(k: Kit, x: number, z: number, h: number, kind: Canopy, s = 1) {
  const [c1, c2, c3] = CANOPY[kind];
  const f = k.fol;
  k.b.box(0.5 * s, h, 0.5 * s, C.trunk, x, 0, z).box(1.2 * s, 0.2, 0.32 * s, C.woodDark, x, 0, z).box(0.32 * s, 0.2, 1.2 * s, C.woodDark, x, 0, z);
  f.box(2.8 * s, 1.4 * s, 2.6 * s, c1, x, h - 0.3, z);
  f.box(2.0 * s, 1.0 * s, 2.0 * s, c2, x + 0.2 * s, h + 1.0 * s, z - 0.1 * s);
  f.box(1.3 * s, 0.9 * s, 1.2 * s, c1, x - 1.3 * s, h + 0.2 * s, z + 0.6 * s);
  f.box(1.2 * s, 0.8 * s, 1.3 * s, c2, x + 1.2 * s, h + 0.4 * s, z - 0.8 * s);
  // La cara de arriba, más clara: donde le da el sol.
  f.box(1.0 * s, 0.7 * s, 1.0 * s, c3, x - 0.1 * s, h + 1.9 * s, z + 0.1 * s);
  if (kind === 'violeta') {
    for (const [dx, dz, l] of [[-1.1, 0.9, 0.9], [0.9, 1.0, 1.2], [1.2, -0.6, 0.8], [-0.5, -1.2, 1.0]] as const) {
      f.box(0.18, l, 0.18, k.pick(WISTERIA), x + dx * s, h - 0.3 - l, z + dz * s);
    }
  }
}

/** Helecho: cinco frondas que se abren desde el centro. */
export function bosqueFern(k: Kit, x: number, z: number, s = 1) {
  const a0 = k.rand() * Math.PI;
  k.b.box(0.3 * s, 0.22 * s, 0.3 * s, FERN[2]!, x, 0, z);
  for (let i = 0; i < 5; i++) {
    const a = a0 + (i / 5) * Math.PI * 2;
    k.b.boxC(0.95 * s, 0.05, 0.28 * s, FERN[i % 2]!, x + Math.cos(a) * 0.42 * s, 0.3 * s, z + Math.sin(a) * 0.42 * s, 0, -a, 0.42);
  }
}

/** Mata de lavanda: espigas violetas sobre un cojín verde. */
export function bosqueLavender(k: Kit, x: number, z: number) {
  k.b.box(0.55, 0.2, 0.5, '#5E9E4E', x, 0, z);
  for (const [dx, dz] of [[-0.15, -0.1], [0.14, -0.08], [0.0, 0.15]] as const) {
    k.b.box(0.07, 0.26, 0.07, '#7FAE5A', x + dx, 0.2, z + dz).box(0.12, 0.24, 0.12, k.pick(LAVENDER), x + dx, 0.44, z + dz);
  }
}

/** Raíz gruesa que baja desde `from` (en el tronco, con su altura) hasta el piso en `to`, con musgo encima. */
export function bosqueRoot(k: Kit, from: readonly [number, number, number], to: readonly [number, number], t = 0.5) {
  const [x0, y0, z0] = from;
  const [dx, dz] = [to[0] - x0, to[1] - z0];
  const run = Math.hypot(dx, dz);
  const len = Math.hypot(run, y0);
  const [ry, rz] = [Math.atan2(-dz, dx), -Math.atan2(y0, run)];
  const [cx, cy, cz] = [x0 + dx / 2, y0 / 2 + t * 0.3, z0 + dz / 2];
  k.b.boxC(len, t, t * 1.1, k.pick(BARK), cx, cy, cz, 0, ry, rz);
  k.b.boxC(len * 0.6, 0.08, t * 0.9, k.pick(MOSS), cx, cy + t / 2, cz, 0, ry, rz);
}

/** Farolito colgante: cadena desde `top`, tapa, luz (se prende con su nivel) y base. */
export function bosqueLantern(k: Kit, x: number, y: number, z: number, top: number, color: string, level = k.autoLevel()) {
  k.b.box(0.04, top - y - 0.36, 0.04, '#4A3A30', x, y + 0.36, z);
  k.b.box(0.34, 0.07, 0.34, C.woodDark, x, y + 0.32, z).box(0.3, 0.05, 0.3, C.woodDark, x, y - 0.05, z);
  k.light(0.26, 0.32, 0.26, x, y, z, level, color);
}

/** Luciérnagas alrededor de (x, z): puntitos que brillan; aparecen más con el nivel de la esfera. */
export function bosqueFireflies(k: Kit, x: number, z: number, r: number, n: number, y0 = 0.5, y1 = 2.6) {
  for (let i = 0; i < n; i++) {
    const level = k.autoLevel();
    const a = k.rand() * Math.PI * 2;
    const d = r * Math.sqrt(k.rand());
    if (level >= 0) k.glow(level).box(0.09, 0.09, 0.09, FIREFLY, x + Math.cos(a) * d, k.rnd(y0, y1), z + Math.sin(a) * d);
  }
}

/**
 * Árbol del bosque cercano del fondo, al pie de la ladera: tronco y dos copas en
 * las mallas del kit (como los arbolitos de antes) y el resto de su silueta,
 * según la especie, en las de la lejanía.
 */
function hazyTree(k: Kit, f: Far, kind: Species, x: number, y: number, z: number, s: number) {
  const leaf = [k.pick(HAZE), k.pick(HAZE)] as const;
  farTree(f, kind === 'mata' ? 'copa' : kind, x, y, z, s, 0, { b: k.b, fol: k.fol, leaf });
}

/**
 * Tramo de la ladera, a lo largo del borde de atrás (`along` = 'x') o del de la
 * izquierda ('z'): al pie, un murete de piedra seca con musgo; si `step`, una
 * escalerita de dos peldaños que sube la orilla; y `trees` árboles del bosque
 * cercano en la orilla (o, con `spots`, en esos lugares y de escala `ts`).
 */
function hill(k: Kit, f: Far, cells: readonly Cell[], u: number, w: number, h: number, step: boolean, along: 'x' | 'z', trees: number, spots?: readonly (readonly [number, number])[], ts = 1) {
  const at = (a: number, out: number): [number, number] => (along === 'x' ? [a, FRONT + out] : [FRONT + out, a]);
  const box = (a: number, out: number, len: number, bh: number, thick: number, color: string, y: number) => {
    const [x, z] = at(a, out);
    if (along === 'x') k.b.box(len, bh, thick, color, x, y, z);
    else k.b.box(thick, bh, len, color, x, y, z);
  };
  const toe = 0.42 + h * 0.06;
  box(u, 0.1, w * 0.7, toe, 0.24, k.pick(RIDGE), 0);
  box(u, 0.1, w * 0.7 + 0.06, 0.08, 0.3, veil(MOSS[1]!, 0.05), toe);
  if (step) {
    const [sx, sz] = at(u + 0.2, -0.3);
    const bank = Math.max(0.5, groundAt(cells, sx, sz) - 0.16);
    const color = k.pick(RIDGE);
    box(u + 0.2, 0.17, 0.7, bank * 0.36, 0.34, color, 0);
    box(u + 0.2, 0.06, 0.7, bank * 0.7, 0.2, color, 0);
  }
  for (let i = 0; i < trees; i++) {
    const a = u - w / 2 + 0.8 + i * 2.2 + k.rand() * 0.6;
    const off = (k.rand() - 0.5) * 0.5;
    const s = (0.8 + k.rand() * 0.4) * ts;
    const spot = spots?.[i];
    const [x, z] = spot ? [spot[0] + off * 0.3, spot[1] + off * 0.3] : at(a, -0.55 + off);
    hazyTree(k, f, spot ? pickR(f, ['cipres', 'pino'] as const) : species(f, 0.3), x, groundAt(cells, x, z), z, s);
  }
}

/**
 * Lejanía: por los dos bordes del fondo sube una ladera de bosque profundo en
 * tres filas (orilla con el bosque cercano, ladera con muros y sendero, cordillera
 * alta y velada) y, en la esquina, la mesa con el castillo, la cascada y la
 * escalera (lo que se ve por el catalejo del mirador).
 *
 * Gasta del kit exactamente lo de antes (91 sorteos, 64 cajas fijas, 30 copas y
 * una luz): lo que se arma después, el primer plano, sale idéntico. Todo lo demás
 * va con sorteo y mallas propios (mente-background-kit).
 */
export function bosqueRidge(k: Kit) {
  const lit = litLevel(k);
  const f = createFar(k, lit);
  const cells = menteRelief(f);
  // Los dos árboles del tramo del castillo van sobre la mesa, a sus costados (chicos: no lo tapan).
  hill(k, f, cells, -12.4, 5.2, 4.4, false, 'x', 2, [[-14.55, -12.6], [-11.2, -14.0]], 0.5);
  for (const [u, w, h, step] of [[-7.8, 4.2, 3.2, false], [-3.4, 4.8, 2.2, true], [1.6, 5.4, 1.6, true], [6.8, 5.0, 2.4, true], [11.6, 4.8, 1.8, true]] as const) {
    hill(k, f, cells, u, w, h, step, 'x', 2);
  }
  for (const [u, w, h] of [[-8.0, 4.4, 3.4], [-3.4, 4.4, 2.4], [1.4, 4.6, 1.6]] as const) hill(k, f, cells, u, w, h, true, 'z', 1);
  // Poza de la cascada en la terraza al pie de la mesa.
  k.b.box(1.2, 0.05, 0.62, '#7FD0F0', FALL_X - 0.05, TERRACE_TOP + 0.06, MESA_FRONT + 0.42);
  k.b.box(1.3, 0.14, 0.1, '#CBBFA6', FALL_X - 0.05, TERRACE_TOP + 0.04, FRONT - 0.05).box(0.7, 0.1, 0.22, '#F4FCFF', FALL_X, TERRACE_TOP + 0.08, MESA_FRONT + 0.14);
  // Cuerpo del castillo (torre mayor con techo en pisos, torre del este, muro con almenas y bandera); su detalle va en la lejanía.
  const [x, y, z] = CASTLE;
  const stone = '#EADFCB';
  const roof = '#7C5CC9';
  k.b.box(1.1, 2.3, 1.1, stone, x, y, z).box(1.32, 0.26, 1.32, roof, x, y + 2.3, z).box(0.92, 0.34, 0.92, '#6A4DB5', x, y + 2.56, z).box(0.5, 0.42, 0.5, roof, x, y + 2.9, z);
  k.b.box(0.8, 1.7, 0.8, stone, x + 1.4, y, z + 0.4).box(0.98, 0.24, 0.98, roof, x + 1.4, y + 1.7, z + 0.4).box(0.56, 0.36, 0.56, '#9C7FE0', x + 1.4, y + 1.94, z + 0.4);
  k.b.box(1.7, 0.85, 0.34, stone, x + 0.55, y, z + 0.75);
  for (const dx of [-0.05, 0.55, 1.15]) k.b.box(0.18, 0.18, 0.34, stone, x + dx, y + 0.85, z + 0.75);
  k.b.box(0.05, 0.7, 0.05, C.woodDark, x, y + 3.32, z).box(0.38, 0.22, 0.04, '#B597F0', x + 0.21, y + 3.72, z);
  k.light(0.24, 0.32, 0.05, x, y + 1.3, z + 0.56, lit, '#FFD98A', '#6B6F8A');
  menteCastle(f, CASTLE);
  finishFar(k, f);
}
