import { type Coast, QUAY, SEA, SH } from './digital-background-coast';

/*
 * Relieve de la otra orilla (marco de digital-background-coast.ts). A la
 * izquierda, un promontorio de acantilados con el mirador en su loma; al
 * centro, el estrecho por donde la bahía se abre al horizonte; a la derecha, la
 * ladera del barrio en terrazas con muros de contención, y detrás dos lomas
 * con olivares y cipreses: la segunda, más alta y velada, asoma por encima.
 */

/** Plataforma del barrio con su muro al frente: [x0, x1, frente, fondo, alto]. */
export type Terrace = readonly [number, number, number, number, number];

/** De la costanera hacia arriba; los huecos entre plataformas son ladera, callejones y escalinatas. */
export const TERRACES: readonly Terrace[] = [
  [-1, 34, -52, -60, QUAY],
  [1, 8.4, -60, -66, 0.9],
  [10.6, 20, -61, -66.5, 1.4],
  [20, 32, -60, -66, 0.7],
  [3.6, 9.0, -66, -72, 3.3],
  [10.6, 16.4, -66.5, -72, 3.9],
  [18.2, 30, -66, -72.5, 3.6],
  [5.0, 9.2, -72, -78, 5.4],
  [10.8, 21.5, -71.5, -80, 6.0],
  [23, 31, -72.5, -78, 5.3],
  [9.5, 17, -80, -85, 8.0],
  [19, 28, -79, -85.5, 8.4],
];

/** Loma del mirador, aplanada. */
export const KNOLL = { x: -11, z: -55.5, y: 5.8, r: 2.6 } as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Borde del promontorio que da al estrecho (se abre hacia el fondo). */
const headRight = (z: number) => -5 - Math.max(0, -50 - z) * 0.22;
/** Orilla del promontorio: avanza hacia la cámara junto al mirador y se recoge en la punta. */
const headShore = (x: number) => -46 + 3 * Math.exp(-(((x + 14) / 7) ** 2)) - 6 * clamp01((x + 9) / 4) ** 2;
/** Borde del barrio que da al estrecho. */
const leftEdge = (z: number) => -1 + Math.max(0, -52 - z) * 0.17;

export function terraceAt(x: number, z: number): Terrace | undefined {
  return TERRACES.find(([x0, x1, zf, zb]) => x >= x0 && x < x1 && z <= zf && z > zb);
}

function headland(x: number, z: number): number | null {
  const shore = headShore(x);
  if (z > shore || z < -92) return null;
  const kd = Math.hypot(x - KNOLL.x, z - KNOLL.z);
  if (kd < KNOLL.r) return KNOLL.y;
  const inland = shore - z;
  let y = 1.8 + 2.6 * Math.min(1, inland / 8) + 1.6 * Math.exp(-((kd / 6) ** 2)) + Math.sin(x * 0.5 + z * 0.3) * 0.4;
  y -= Math.max(0, inland - 18) * 0.12;
  const edge = headRight(z) - x;
  if (edge < 4) y = SEA + (y - SEA) * Math.max(0.3, edge / 4);
  return y;
}

/** Ladera del barrio y lomas de atrás (sin las plataformas). */
function hill(x: number, z: number): number | null {
  if (z > -52 || z < -128) return null;
  const back = -52 - z;
  let y = QUAY + back * 0.29 + Math.sin(x * 0.41 + z * 0.17) * 0.5 + Math.sin(x * 0.12 - z * 0.27) * 0.6;
  // Primera loma: cresta quebrada que baja hacia la derecha y vuelve a bajar detrás.
  const crest = 11.4 + Math.sin(x * 0.27 + 1.3) * 1.3 + Math.sin(x * 0.71) * 0.5 - Math.max(0, x - 30) * 0.45;
  y = Math.min(y, crest - Math.max(0, -102 - z) * 0.5);
  // Segunda loma, más alta y lejana: solo a la derecha del estrecho.
  if (z < -110 && x > 10) y = Math.max(y, 14.2 + Math.sin(x * 0.19) * 1.6 + Math.sin(x * 0.53 + 0.7) * 0.6 - Math.max(0, 16 - x) * 0.6);
  const edge = x - leftEdge(z);
  if (edge < 0) return null;
  if (edge < 5) y = SEA + (y - SEA) * Math.max(0.3, edge / 5);
  return y;
}

export function groundAt(x: number, z: number): number | null {
  if (x < headRight(z)) return headland(x, z);
  return hill(x, z);
}

/** Pasto por manchas grandes (vecinos del mismo tono se juntan en una sola caja). */
function grass(x: number, z: number): string {
  const n = Math.sin(x * 0.23 + z * 0.11) + Math.sin(z * 0.19 - x * 0.07);
  return n > 0.9 ? '#B7B072' : n > 0.1 ? '#8DBB5E' : n > -0.7 ? '#7FAE57' : '#98C468';
}

export function terrain(c: Coast) {
  for (const t of TERRACES) terrace(c, t);
  ground(c);
}

/** Muro de contención con su relleno, piso, cornisa, contrafuertes y alguna buganvilla colgando. */
function terrace(c: Coast, [x0, x1, zf, zb, y]: Terrace) {
  const w = x1 - x0;
  const x = (x0 + x1) / 2;
  c.box(w, y - SEA + 0.4, zf - zb, SH.wall, x, SEA - 0.4, (zf + zb) / 2);
  c.box(w - 0.1, 0.06, zf - zb - 0.1, SH.pave, x, y, (zf + zb) / 2);
  if (y === QUAY) return;
  c.box(w + 0.1, 0.18, 0.34, SH.cornice, x, y - 0.14, zf - 0.12);
  for (let bx = x0 + 1.4; bx < x1 - 0.8; bx += c.rnd(2.6, 3.8)) {
    c.box(0.42, y - QUAY - 0.5, 0.26, SH.wall2, bx, QUAY, zf + 0.1);
    if (c.chance(0.3)) c.box(1.0, 1.1, 0.14, c.chance(0.6) ? SH.pink : SH.leaf, bx + 0.9, y - 1.2, zf + 0.06);
  }
}

/** Cuadrícula de suelo: columnas de pasto o roca, juntas por filas cuando tienen el mismo alto. */
function ground(c: Coast) {
  const sky = new Skyline();
  for (let z0 = -42; z0 > -128; ) {
    const step = z0 > -84 ? 2 : 3;
    const z = z0 - step / 2;
    const row: Run[] = [];
    let last: Run | undefined;
    for (let x0 = -32; x0 < 40; x0 += step) {
      const x = x0 + step / 2;
      const terraced = terraceAt(x, z);
      const raw = terraced ? null : groundAt(x, z);
      const seen = raw !== null && sky.sees(x0, x0 + step, raw, z0 - step);
      if (terraced) sky.raise(x0, x0 + step, terraced[4], z0 - step);
      if (raw === null || !seen) {
        if (raw !== null && sky.sees(x0, x0 + step, raw + 3, z) && raw > SEA + 0.9) vegetation(c, x, z, Math.round(raw * 2) / 2, step);
        if (raw !== null) sky.raise(x0, x0 + step, raw, z0 - step);
        last = undefined;
        continue;
      }
      sky.raise(x0, x0 + step, raw, z0 - step);
      const y = Math.round(raw * 2) / 2;
      const ahead = terraceAt(x, z + step)?.[4] ?? groundAt(x, z + step);
      const front = ahead === null ? null : Math.round(ahead * 2) / 2;
      const key = y < SEA + 0.9 ? 'sand' : front === null || y - front >= 1.6 ? 'rock' : y - front >= 0.8 ? 'bank' : grass(x, z);
      if (last && last.y === y && last.key === key && (key !== 'rock' || last.front === front)) last.x1 = x0 + step;
      else row.push((last = { x0, x1: x0 + step, y, key, front }));
      if (key !== 'sand' && key !== 'rock') vegetation(c, x, z, y, step);
    }
    for (const r of row) cells(c, r.x0, r.x1, z, step, r.y, r.key, r.front);
    z0 -= step;
  }
}

/**
 * Lo que la cámara de la isla ya tiene tapado, por rayos desde ella (en este
 * marco está en x 1.2, y 14, z 18.6): el suelo que queda detrás de una loma o
 * de una terraza más cercana no se arma.
 */
class Skyline {
  private readonly top = new Map<number, number>();
  private keys(x0: number, x1: number, z: number): number[] {
    const d = 18.6 - z;
    const out: number[] = [];
    for (let k = Math.floor(((x0 - 1.2) / d) * 120); k <= Math.floor(((x1 - 1.2) / d) * 120); k++) out.push(k);
    return out;
  }
  sees(x0: number, x1: number, y: number, z: number): boolean {
    const a = (y - 14) / (18.6 - z);
    return this.keys(x0, x1, z).some((k) => a > (this.top.get(k) ?? -Infinity) - 0.025);
  }
  raise(x0: number, x1: number, y: number, z: number) {
    const a = (y - 14) / (18.6 - z);
    for (const k of this.keys(x0, x1, z)) this.top.set(k, Math.max(a, this.top.get(k) ?? -Infinity));
  }
}

interface Run {
  x0: number;
  x1: number;
  y: number;
  key: string;
  front: number | null;
}

/** Una fila de columnas iguales: roca con estratos y espuma si da al mar; barranco con pasto arriba. */
function cells(c: Coast, x0: number, x1: number, z: number, step: number, y: number, key: string, front: number | null) {
  const w = x1 - x0;
  const x = (x0 + x1) / 2;
  const zf = z + step / 2;
  if (key === 'sand') {
    c.box(w, y - SEA + 0.4, step, SH.sand, x, SEA - 0.4, z);
    return;
  }
  if (key === 'rock' || key === 'bank') {
    const top = key === 'rock' && front === null ? '#8DBB5E' : grass(x, z);
    c.box(w, y - SEA + 0.1, step, key === 'rock' ? SH.rock : '#B89B78', x, SEA - 0.4, z);
    c.box(w + 0.04, 0.32, step + 0.04, top, x, y - 0.3, z);
    if (key === 'rock') {
      // Estratos claros y la base mojada; espuma y rocas sueltas donde rompe el mar.
      const low = front ?? SEA;
      if (y - low > 2) c.box(w + 0.04, 0.2, 0.08, '#CDB596', x, low + (y - low) * 0.45, zf + 0.02);
      if (y - low > 3.5) c.box(w + 0.04, 0.16, 0.08, SH.rock2, x, low + (y - low) * 0.72, zf + 0.02);
      if (front === null) {
        c.box(w + 0.04, 0.4, 0.08, SH.wet, x, SEA - 0.1, zf + 0.02);
        c.box(w + 0.3, 0.1, 0.6, SH.foam, x, SEA - 0.02, zf + 0.3);
        if (c.chance(0.5)) {
          const s = c.rnd(0.6, 1.2);
          c.box(s, s * 0.7, s, c.chance(0.5) ? SH.rock : SH.rock2, x + c.rnd(-w / 3, w / 3), SEA - 0.3, zf + c.rnd(0.6, 1.6));
        }
      }
    }
    return;
  }
  c.box(w, y - SEA + 0.4, step, key, x, SEA - 0.4, z);
}

/** Árboles en la ladera: pinos piñoneros, olivos en hileras, cipreses en grupos. Más tupido en las lomas. */
function vegetation(c: Coast, x: number, z: number, y: number, step: number) {
  const far = z < -84;
  if (!c.chance(far ? 0.22 : x < -18 ? 0.16 : x < -5 ? 0.3 : 0.2)) return;
  const px = x + c.rnd(-step / 3, step / 3);
  const pz = z + c.rnd(-step / 3, step / 3);
  const roll = c.rnd(0, 1);
  if (roll < 0.3) cypress(c, px, pz, y, c.rnd(2.2, 3.4));
  else if (roll < 0.58) umbrellaPine(c, px, pz, y, c.rnd(1.8, 2.6));
  else olive(c, px, pz, y);
  if (!far && c.chance(0.2)) cypress(c, px + c.rnd(0.7, 1.0), pz + 0.3, y, c.rnd(1.8, 2.6));
}

export function cypress(c: Coast, x: number, z: number, y: number, h: number) {
  c.box(0.72, h * 0.6, 0.72, SH.cypress, x, y, z).box(0.52, h * 0.3, 0.52, '#3B7745', x, y + h * 0.6, z);
  c.box(0.26, h * 0.16, 0.26, '#3B7745', x, y + h * 0.9, z);
}

export function umbrellaPine(c: Coast, x: number, z: number, y: number, h: number) {
  c.box(0.22, h, 0.22, SH.trunk, x, y, z);
  c.box(2.1, 0.5, 1.7, SH.pine, x + 0.15, y + h, z).box(1.4, 0.36, 1.2, '#4C8A4E', x + 0.05, y + h + 0.45, z - 0.05);
}

export function olive(c: Coast, x: number, z: number, y: number) {
  c.box(0.2, 0.55, 0.2, '#8A6A4C', x, y, z);
  c.box(1.25, 0.7, 1.15, SH.olive, x, y + 0.5, z);
  if (z > -84) c.box(0.7, 0.36, 0.7, '#A1B47F', x + 0.2, y + 1.15, z - 0.1);
}
