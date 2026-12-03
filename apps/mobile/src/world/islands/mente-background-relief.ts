import { farBoulders, farRoot, farTree, species } from './mente-background-forest';
import { type Far, pickR, rnd, veil } from './mente-background-kit';

/*
 * Ladera del fondo: por los dos bordes lejanos de la isla (atrás, z = −15, y a
 * la izquierda, x = −15) el terreno sube en tres filas de columnas de ancho
 * desparejo: adelante la orilla baja con el bosque cercano, en medio la ladera
 * con muros de piedra seca y un sendero, atrás la cordillera alta y velada con
 * sus crestas rotas. La cresta sube hacia la esquina lejana y deja un collado
 * detrás del castillo (su silueta queda contra el cielo).
 */

/** Frente de la lejanía (z en el borde de atrás, x en el de la izquierda): de aquí al borde sube la ladera. */
export const FRONT = -11.4;
/** Mesa del castillo con su terraza: la ladera no la pisa. */
export const MESA = { x0: -15, x1: -11.0, z0: -15, z1: FRONT } as const;

type Row = 0 | 1 | 2;
/** Hondo de cada fila, medido desde el frente hacia el borde. */
const ROWS: readonly (readonly [number, number])[] = [[0, 1.1], [1.1, 2.4], [2.4, 3.6]];
/** Parte de la cresta que alcanza cada fila. */
const ROW_H = [0.36, 0.66, 1] as const;
/** Velo de cada fila: lo de atrás se siente más lejos. */
const ROW_VEIL = [0.04, 0.22, 0.44] as const;
/** Escala de los árboles en cada fila (más chicos atrás: se ven más lejos). */
const ROW_TREE: readonly (readonly [number, number])[] = [[0.82, 1.08], [0.58, 0.82], [0.4, 0.58]];

/** Altura de la cresta a lo largo de cada borde, desde la esquina lejana hacia afuera. */
const CREST = {
  back: [[-11.0, 7.0], [-9.8, 9.0], [-8.6, 8.4], [-7.2, 7.0], [-5.6, 5.6], [-3.5, 4.8], [-1, 4.2], [2, 3.6], [5, 3.0], [8, 3.4], [11, 2.8], [15, 2.4]],
  left: [[-11.4, 2.2], [-10.4, 3.2], [-9.4, 6.2], [-8.4, 7.4], [-7.0, 6.6], [-5.6, 5.4], [-3.5, 4.0], [0, 3.0], [3.6, 2.4]],
} as const;

const EARTH = ['#9C8A70', '#A38F72', '#927F66'];
const STONE = ['#C2B6A0', '#B9AC92', '#CDC1A9', '#B2A58C'];
const DRY = ['#D8CDB6', '#CBBFA6', '#BFB298'];
const GRASS = ['#7DBE5A', '#8CC764', '#74B353'];
const MOSS = ['#6FAE48', '#86C25A'];
const PATH = '#E3D2A8';
const MEADOW = '#A6D877';

export interface Cell {
  edge: 'back' | 'left';
  row: Row;
  /** Centro y medidas en x y z. */
  x: number;
  z: number;
  sx: number;
  sz: number;
  /** Altura de su pasto. */
  h: number;
  /** En la esquina que se ve desde el claro: más densa y con más detalle. */
  hero: boolean;
}

function crest(edge: Cell['edge'], u: number): number {
  const pts = CREST[edge];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [u0, h0] = pts[i]!;
    const [u1, h1] = pts[i + 1]!;
    if (u <= u1) return h0 + (h1 - h0) * Math.max(0, (u - u0) / (u1 - u0));
  }
  return pts[pts.length - 1]![1];
}


/** Punto sobre la cara de frente de la columna: `along` a lo largo, `out` hacia afuera. */
function face(c: Cell, along: number, out: number): [number, number] {
  return c.edge === 'back' ? [c.x + along, c.z + c.sz / 2 + out] : [c.x + c.sx / 2 + out, c.z + along];
}

/** Caja pegada a la cara de frente: `w` a lo largo, `d` de grueso (hacia afuera). */
function onFace(f: Far, c: Cell, along: number, out: number, w: number, h: number, d: number, color: string, y: number) {
  const [x, z] = face(c, along, out);
  if (c.edge === 'back') f.b.box(w, h, d, color, x, y, z);
  else f.b.box(d, h, w, color, x, y, z);
}

/** Columnas de las tres filas por los dos bordes (sin pisar la mesa del castillo). */
function layout(f: Far): Cell[] {
  const cells: Cell[] = [];
  for (const edge of ['back', 'left'] as const) {
    const [u0, u1] = edge === 'back' ? [MESA.x1, 14.8] : [FRONT, 3.6];
    ROWS.forEach(([v0, v1], i) => {
      const row = i as Row;
      for (let u = u0; u < u1 - 0.4; ) {
        const hero = edge === 'back' ? u < -5.4 : u < -5;
        const w = Math.min(hero ? rnd(f, 0.95, 1.45) : rnd(f, 1.6, 2.4), u1 - u);
        const um = u + w / 2;
        u += w;
        const depth = v1 - v0;
        const across = FRONT - (v0 + v1) / 2;
        const [x, z, sx, sz] = edge === 'back' ? [um, across, w, depth] : [across, um, depth, w];
        const h = Math.max(0.7, crest(edge, um) * ROW_H[row] * rnd(f, 0.86, 1.12));
        cells.push({ edge, row, x, z, sx: sx - 0.02, sz: sz - 0.02, h, hero });
      }
    });
  }
  return cells;
}

/** Cuerpo de una columna: tierra abajo, roca arriba algo metida (se lee el estrato) y pasto con alero. */
function body(f: Far, c: Cell) {
  const t = ROW_VEIL[c.row];
  const low = c.h * rnd(f, 0.38, 0.55);
  f.b.box(c.sx, low, c.sz, veil(pickR(f, EARTH), t), c.x, 0, c.z);
  const [ix, iz] = c.edge === 'back' ? [0, 0.1] : [0.1, 0];
  f.b.box(c.sx - ix, c.h - low, c.sz - iz, veil(pickR(f, STONE), t), c.x - ix / 2, low, c.z - iz / 2);
  f.b.box(c.sx + 0.1, 0.16, c.sz + 0.1, veil(pickR(f, GRASS), t), c.x, c.h, c.z);
  const span = c.edge === 'back' ? c.sx : c.sz;
  // Repisa de roca con musgo que sale de la cara.
  if (f.r() < (c.hero ? 0.55 : 0.3) && c.h > 1.2) {
    const y = c.h * rnd(f, 0.3, 0.72);
    const w = span * rnd(f, 0.3, 0.55);
    const a = rnd(f, -0.25, 0.25) * span;
    onFace(f, c, a, 0.12, w, 0.28, 0.3, veil(pickR(f, STONE), t), y);
    onFace(f, c, a, 0.14, w * 0.9, 0.07, 0.3, veil(pickR(f, MOSS), t), y + 0.28);
  }
  // Musgo que cuelga del alero.
  if (f.r() < (c.hero ? 0.4 : 0.15)) onFace(f, c, rnd(f, -0.35, 0.35) * span, 0.04, 0.14, rnd(f, 0.3, 0.7), 0.06, veil(pickR(f, MOSS), t), c.h - 0.6);
}

/** Muro de piedra seca al pie de la columna (sostiene la ladera), con hiladas y musgo encima. */
function retainingWall(f: Far, c: Cell) {
  const t = ROW_VEIL[c.row];
  const span = (c.edge === 'back' ? c.sx : c.sz) - 0.1;
  const h = Math.min(c.h * 0.5, 1.3);
  onFace(f, c, 0, 0.06, span, h, 0.16, veil(pickR(f, DRY), t), c.h * 0.5 - h);
  onFace(f, c, rnd(f, -0.2, 0.2), 0.1, span * 0.55, h * 0.3, 0.12, veil(pickR(f, DRY), t), c.h * 0.5 - h * 0.62);
  onFace(f, c, 0, 0.08, span, 0.08, 0.2, veil(pickR(f, MOSS), t), c.h * 0.5);
}

/** Pico que rompe la cresta: roca angosta con un poco de pasto y un pinito velado. */
function spire(f: Far, c: Cell) {
  const t = ROW_VEIL[2] + 0.06;
  const w = rnd(f, 0.45, 0.8);
  const h = rnd(f, 0.7, 1.7);
  const [x, z] = [c.x + rnd(f, -0.25, 0.25) * c.sx, c.z + rnd(f, -0.25, 0.25) * c.sz];
  f.b.box(w, h, w * rnd(f, 0.8, 1.1), veil(pickR(f, STONE), t), x, c.h, z);
  f.b.box(w * 0.7, h * 0.4, w * 0.6, veil(pickR(f, STONE), t + 0.06), x + w * 0.1, c.h + h, z);
  f.b.box(w + 0.06, 0.1, w + 0.06, veil(pickR(f, GRASS), t), x, c.h + h * 0.55, z);
}

/** Árboles sobre una columna: más y más grandes adelante, chicos y velados atrás; a veces un claro. */
function grove(f: Far, c: Cell) {
  const t = ROW_VEIL[c.row];
  if (c.edge === 'left' && c.z < -9.4) {
    // Al pie del castillo, solo matas: el claro deja ver la mesa, la escalera y la cascada.
    farTree(f, 'mata', c.x + rnd(f, -0.2, 0.2) * c.sx, c.h + 0.16, c.z, rnd(f, 0.5, 0.75), t);
    return;
  }
  const n = c.hero ? [2, 3, 3][c.row]! : c.row < 2 || f.r() < 0.6 ? 1 : 0;
  if (c.row < 2 && f.r() < 0.16) {
    // Claro: pradito más claro con un peñasco y una mata de lavanda.
    f.b.box(c.sx * 0.7, 0.04, c.sz * 0.6, veil(MEADOW, t), c.x, c.h + 0.16, c.z);
    farBoulders(f, c.x + rnd(f, -0.2, 0.2) * c.sx, c.h + 0.16, c.z, 0.7, t);
    f.fol.box(0.4, 0.3, 0.35, veil('#A98AEC', t), c.x - 0.2 * c.sx, c.h + 0.18, c.z + 0.15 * c.sz);
    return;
  }
  const [lo, hi] = ROW_TREE[c.row]!;
  for (let i = 0; i < n; i++) {
    const x = c.x + rnd(f, -0.32, 0.32) * c.sx;
    const z = c.z + rnd(f, -0.3, 0.3) * c.sz;
    const s = rnd(f, lo, hi);
    farTree(f, species(f, c.row === 2 ? 0.14 : 0.26), x, c.h + 0.16, z, s, t);
    // Raíces que bajan por la orilla desde los árboles de adelante.
    if (c.row === 0 && c.hero && f.r() < 0.6) {
      const [fx, fz] = face(c, c.edge === 'back' ? x - c.x : z - c.z, 0.04);
      farRoot(f, fx, c.h + 0.1, fz, c.edge === 'back' ? 'x' : 'z', t);
    }
  }
}

/**
 * Arma la ladera con su bosque, muros, sendero, raíces y peñascos.
 * Devuelve las columnas (para quien quiera apoyar algo en ellas).
 */
export function menteRelief(f: Far): Cell[] {
  const cells = layout(f);
  for (const c of cells) {
    body(f, c);
    if (c.row < 2 && (c.hero ? f.r() < 0.4 : f.r() < 0.18) && c.h > 1.4) retainingWall(f, c);
    if (c.row === 2 && f.r() < (c.hero ? 0.55 : 0.25)) spire(f, c);
    // Sendero por la fila del medio: lajas claras sobre el pasto, de columna en columna.
    if (c.row === 1 && c.hero) {
      const [w, d] = c.edge === 'back' ? [c.sx + 0.1, 0.38] : [0.38, c.sz + 0.1];
      const [ox, oz] = c.edge === 'back' ? [0, 0.2] : [0.2, 0];
      f.b.box(w, 0.04, d, veil(PATH, ROW_VEIL[1]), c.x + ox, c.h + 0.16, c.z + oz);
    }
    grove(f, c);
    // Peñascos al pie de la orilla de adelante.
    if (c.row === 0 && f.r() < (c.hero ? 0.6 : 0.35)) {
      const span = c.edge === 'back' ? c.sx : c.sz;
      const [x, z] = face(c, rnd(f, -0.35, 0.35) * span, -0.12);
      farBoulders(f, x, 0, z, 0.8, 0);
    }
  }
  return cells;
}
