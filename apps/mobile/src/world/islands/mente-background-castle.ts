import { farTree } from './mente-background-forest';
import { type Far, pickR, veil } from './mente-background-kit';
import { type Cell, FRONT, MESA } from './mente-background-relief';

/*
 * La esquina lejana del Bosque de la Mente: la mesa de roca en estratos donde
 * se alza el castillo (al que apunta el catalejo del mirador), su terraza con
 * la poza, el velo de la cascada que cae de la mesa, la escalera tallada que
 * sube a la puerta y los peñascos velados detrás. El cuerpo del castillo (torre
 * mayor, torre del este, muro del frente) lo arma la lejanía del kit; aquí va
 * todo su detalle: torres con techos distintos, salón de techo a dos aguas con
 * chimenea, ventanas con dintel y alféizar, portón, estandartes y almenas.
 */

const STONE = '#EADFCB';
const STONE_2 = '#DCCFB6';
const TRIM = '#F6EEDD';
const ROOF = '#7C5CC9';
const ROOF_DARK = '#6A4DB5';
const ROOF_LIT = '#9C7FE0';
const PANE = '#4B3F63';
const LIT = '#FFD98A';
const CLIFF = ['#B9AC92', '#C2B6A0', '#AFA189'];
const EARTH = '#9C8A70';
const GRASS = ['#7DBE5A', '#8CC764'];
const MOSS = ['#6FAE48', '#86C25A'];
const WATER = '#7FD0F0';
const FALL = ['#CFEFFB', '#BDEBFA'];
const FOAM = '#F4FCFF';

/** Velo del castillo: un poco, para que se sienta lejos sin perder su piedra cálida. */
const CV = 0.1;
const cv = (c: string) => veil(c, CV);

/** Frente de la mesa (cara que mira al claro) y altura de su pasto (donde se apoya el castillo). */
export const MESA_FRONT = -12.25;
export const MESA_TOP = 4.4;
/** Terraza con la poza, al pie del frente de la mesa. */
export const TERRACE_TOP = 1.1;
/** Pie de la escalera tallada (en x): sube hacia la izquierda, a la puerta. */
const STAIR_X = -11.3;
/** Centro de la cascada (en x) sobre el frente de la mesa. */
export const FALL_X = -13.3;

/** Altura del pasto en (x, z): sobre la mesa, su terraza o la columna de la ladera que lo contiene (0 fuera). */
export function groundAt(cells: readonly Cell[], x: number, z: number): number {
  if (x < MESA.x1 && z < MESA.z1) return z < MESA_FRONT ? MESA_TOP + 0.16 : TERRACE_TOP + 0.1;
  const c = cells.find((c) => Math.abs(x - c.x) <= c.sx / 2 + 0.01 && Math.abs(z - c.z) <= c.sz / 2 + 0.01);
  return c ? c.h + 0.16 : 0;
}

/**
 * Ventana de cara al frente (+z) o al costado (+x): vidrio hundido, dintel y
 * alféizar que sobresalen; si `lit`, prendida en la malla de luces.
 */
function win(f: Far, x: number, y: number, z: number, w: number, h: number, side: 'z' | 'x', lit = false) {
  const box = (bw: number, bh: number, out: number, color: string, by: number) =>
    side === 'z' ? f.b.box(bw, bh, out * 2, color, x, by, z) : f.b.box(out * 2, bh, bw, color, x, by, z);
  box(w, h, 0.02, cv(PANE), y);
  box(w + 0.12, 0.05, 0.06, cv(TRIM), y - 0.05);
  box(w + 0.08, 0.06, 0.045, cv(TRIM), y + h);
  if (lit && f.glow) side === 'z' ? f.glow.box(w - 0.02, h - 0.02, 0.07, LIT, x, y + 0.01, z) : f.glow.box(0.07, h - 0.02, w - 0.02, LIT, x, y + 0.01, z);
}

/** Techo en pisos (cónico de bloques), con su punta. */
function tieredRoof(f: Far, x: number, y: number, z: number, widths: readonly number[], tier = 0.3) {
  widths.forEach((w, i) => f.b.box(w, tier, w, cv(i === widths.length - 1 ? ROOF_LIT : i % 2 ? ROOF_DARK : ROOF), x, y + i * tier * 0.9, z));
}

/** Almenas sobre un muro que corre en x, de x0 a x1, a la altura y. */
function merlons(f: Far, x0: number, x1: number, y: number, z: number, d: number) {
  for (let x = x0; x <= x1 + 0.01; x += 0.32) f.b.box(0.16, 0.16, d, cv(STONE), x, y, z);
}

/** Mesa de roca en estratos, con pasto de alero, repisas, musgo colgante y la terraza de la poza. */
function mesa(f: Far) {
  const cx = (MESA.x0 + MESA.x1) / 2;
  const w = MESA.x1 - MESA.x0;
  const back = MESA.z0;
  const d = (k: number) => MESA_FRONT - k - back;
  const zc = (k: number) => back + d(k) / 2;
  f.b.box(w, 1.7, d(0), EARTH, cx, 0, zc(0));
  f.b.box(w - 0.1, 1.5, d(0.09), pickR(f, CLIFF), cx - 0.05, 1.7, zc(0.09));
  f.b.box(w - 0.15, 1.2, d(0.16), pickR(f, CLIFF), cx, 3.2, zc(0.16));
  f.b.box(w + 0.05, 0.16, d(0) + 0.04, GRASS[0]!, cx, MESA_TOP, zc(0) + 0.02);
  // Líneas de los estratos y repisas con musgo en la cara del frente y la del costado (+x).
  for (const y of [1.66, 3.16]) f.b.box(w - 0.05, 0.08, 0.08, '#9E8E76', cx, y, MESA_FRONT - 0.02);
  for (const [x, y, lw] of [[-14.45, 2.6, 0.8], [-14.05, 1.6, 0.6], [-13.95, 3.65, 0.42], [-11.2, 3.5, 0.36]] as const) {
    f.b.box(lw, 0.26, 0.3, pickR(f, CLIFF), x, y, MESA_FRONT + 0.1).box(lw * 0.9, 0.07, 0.3, pickR(f, MOSS), x, y + 0.26, MESA_FRONT + 0.11);
  }
  for (const [z, y] of [[-13.0, 2.7], [-14.1, 1.4]] as const) f.b.box(0.3, 0.26, 0.8, pickR(f, CLIFF), MESA.x1 + 0.1, y, z).box(0.3, 0.07, 0.7, MOSS[1]!, MESA.x1 + 0.11, y + 0.26, z);
  for (const [x, l] of [[-14.65, 0.8], [-14.15, 0.5], [-12.92, 0.9], [-11.08, 0.6]] as const) f.b.box(0.13, l, 0.06, MOSS[0]!, x, MESA_TOP - l, MESA_FRONT + 0.03);
  for (const x of [-14.45, -12.95, -11.2]) f.b.box(0.4, 0.12, 0.14, GRASS[1]!, x, MESA_TOP - 0.04, MESA_FRONT + 0.06);
  // Terraza al pie, con pasto y la poza bajo la cascada.
  const tz = (MESA_FRONT + FRONT) / 2;
  const td = FRONT - MESA_FRONT;
  f.b.box(w, TERRACE_TOP, td, pickR(f, CLIFF), cx, 0, tz).box(w + 0.04, 0.1, td + 0.04, GRASS[1]!, cx, TERRACE_TOP, tz);
}

/** Escalera tallada en la roca: de la terraza sube en diagonal hasta el camino de la puerta del castillo. */
function stair(f: Far) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const top = TERRACE_TOP + (i + 1) * ((MESA_TOP - TERRACE_TOP) / n);
    const x = STAIR_X - i * 0.27;
    f.b.box(0.3, top - TERRACE_TOP, 0.36, i % 2 ? '#D8CDB6' : '#CBBFA6', x, TERRACE_TOP, MESA_FRONT + 0.18);
    f.b.box(0.32, 0.05, 0.4, '#E3D2A8', x, top, MESA_FRONT + 0.18);
  }
  // Barandita de troncos en el borde de la escalera.
  for (let i = 0; i < 3; i++) f.b.box(0.05, 0.4, 0.05, '#6B4426', STAIR_X - 0.1 - i * 0.54, TERRACE_TOP + (i * 2 + 1) * 0.55, MESA_FRONT + 0.35);
}

/** Velo de la cascada: cae del borde de la mesa a la poza, con hilos claros, espuma y bruma. */
function waterfall(f: Far) {
  const x = FALL_X;
  const z = MESA_FRONT + 0.05;
  f.b.box(0.5, 0.05, 0.3, WATER, x, MESA_TOP + 0.13, MESA_FRONT - 0.13);
  f.b.box(0.56, MESA_TOP - TERRACE_TOP + 0.15, 0.06, FALL[0]!, x, TERRACE_TOP, z);
  for (const [dx, y0, l, c] of [[-0.18, 1.6, 2.6, FOAM], [0.02, 2.2, 1.9, FALL[1]!], [0.17, 1.3, 2.4, '#E2F7FD'], [-0.06, 3.1, 1.3, FOAM]] as const) {
    f.b.box(0.07, l, 0.04, c, x + dx, y0, z + 0.04);
  }
  // Labio donde el agua se asoma al caer.
  f.b.box(0.66, 0.08, 0.14, FOAM, x, MESA_TOP + 0.06, MESA_FRONT + 0.05);
  // Poza en la terraza, con orilla de piedra, espuma y bruma.
  f.b.box(1.2, 0.05, 0.62, WATER, x - 0.05, TERRACE_TOP + 0.06, MESA_FRONT + 0.42);
  for (const [dx, dz, s] of [[-0.3, 0.2, 0.32], [0.25, 0.3, 0.26], [0.05, 0.45, 0.22], [-0.45, 0.42, 0.18]] as const) {
    f.b.box(s, s * 0.7, s, '#E8F7FC', x + dx, TERRACE_TOP + 0.08, MESA_FRONT + dz);
  }
}

/** Peñascos velados detrás del castillo: rompen la línea del fondo y dejan pasar el cielo entre ellos. */
function crags(f: Far) {
  const z = MESA.z0 + 0.4;
  for (const [x, w, h, tree] of [[-14.65, 0.62, 1.7, 'pino'], [-14.15, 0.45, 1.0, 'pino'], [-12.45, 0.5, 0.7, null], [-11.85, 0.6, 0.95, null], [-11.3, 0.55, 1.5, 'cipres']] as const) {
    const top = MESA_TOP + 0.16 + h;
    f.b.box(w, h, 0.72, veil(pickR(f, CLIFF), 0.42), x, MESA_TOP + 0.16, z).box(w * 0.65, 0.4, 0.5, veil(pickR(f, CLIFF), 0.5), x + 0.06, top, z - 0.05);
    f.b.box(w + 0.06, 0.09, 0.78, veil(GRASS[0]!, 0.4), x, MESA_TOP + 0.16 + h * 0.6, z);
    if (tree) farTree(f, tree, x + 0.06, top + 0.4, z - 0.05, 0.38, 0.48);
  }
}

/**
 * Detalle del castillo alrededor de su torre mayor en (x, y, z): las piezas que
 * arma el kit (torre mayor, torre del este, muro del frente con su puerta) se
 * completan aquí con lo que le da silueta y escala.
 */
function castle(f: Far, x: number, y: number, z: number) {
  // Torre mayor: cornisas, contrafuertes, estandartes y ventanas (la del medio es la del kit).
  for (const ly of [0.95, 1.8]) f.b.box(1.2, 0.07, 1.2, cv(TRIM), x, y + ly, z);
  for (const dx of [-0.42, 0.42]) f.b.box(0.15, 0.55, 0.03, cv(dx < 0 ? '#8E6BDB' : '#A98AEC'), x + dx, y + 1.2, z + 0.57);
  win(f, x - 0.25, y + 2.0, z + 0.56, 0.16, 0.22, 'z', true);
  win(f, x + 0.25, y + 2.0, z + 0.56, 0.16, 0.22, 'z');
  win(f, x + 0.56, y + 1.25, z - 0.2, 0.18, 0.28, 'x', true);
  win(f, x + 0.56, y + 2.0, z + 0.2, 0.16, 0.22, 'x');
  // Torre del oeste: alta y delgada, techo cónico en pisos y banderín.
  const [wx, wz] = [x - 1.0, z + 0.3];
  f.b.box(0.62, 2.9, 0.62, cv(STONE), wx, y, wz).box(0.72, 0.08, 0.72, cv(TRIM), wx, y + 2.9, wz);
  tieredRoof(f, wx, y + 2.98, wz, [0.82, 0.62, 0.44, 0.26, 0.12], 0.32);
  f.b.box(0.04, 0.55, 0.04, '#4A3A30', wx, y + 4.3, wz).box(0.3, 0.16, 0.03, '#CDB8F7', wx + 0.16, y + 4.62, wz);
  for (const wy of [0.9, 1.55, 2.25]) win(f, wx, y + wy, wz + 0.32, 0.12, 0.24, 'z', wy === 1.55);
  // Torre de atrás: ochavada, de azotea con almenas.
  const [rx, rz] = [x - 0.55, z - 0.7];
  f.b.box(0.82, 2.2, 0.82, cv(STONE_2), rx, y, rz).box(0.82, 2.2, 0.82, cv(STONE_2), rx, y, rz, Math.PI / 4);
  f.b.box(1.0, 0.14, 1.0, cv(TRIM), rx, y + 2.2, rz);
  for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as const) f.b.box(0.2, 0.2, 0.2, cv(STONE_2), rx + dx, y + 2.34, rz + dz);
  win(f, rx + 0.42, y + 1.5, rz + 0.25, 0.14, 0.22, 'z');
  // Salón entre la torre mayor y la del este: techo a dos aguas con cumbrera y chimenea.
  const [hx, hz] = [x + 0.85, z - 0.4];
  f.b.box(1.15, 1.2, 0.9, cv(STONE_2), hx, y, hz);
  f.b.boxC(1.3, 0.1, 0.64, cv(ROOF), hx, y + 1.42, hz + 0.22, 0.62, 0, 0).boxC(1.3, 0.1, 0.64, cv(ROOF_DARK), hx, y + 1.42, hz - 0.22, -0.62, 0, 0);
  f.b.box(1.34, 0.08, 0.1, cv(ROOF_LIT), hx, y + 1.64, hz);
  f.b.box(0.18, 0.5, 0.18, cv('#B9AC92'), hx + 0.35, y + 1.3, hz - 0.2).box(0.24, 0.06, 0.24, cv('#9E8E76'), hx + 0.35, y + 1.8, hz - 0.2);
  win(f, hx - 0.25, y + 0.95, hz + 0.46, 0.14, 0.2, 'z', true);
  win(f, hx + 0.2, y + 0.95, hz + 0.46, 0.14, 0.2, 'z');
  // Torre del este (cuerpo del kit): ventanas al costado y cornisa.
  f.b.box(0.88, 0.07, 0.88, cv(TRIM), x + 1.4, y + 1.2, z + 0.4);
  win(f, x + 1.81, y + 1.3, z + 0.4, 0.14, 0.24, 'x');
  win(f, x + 1.4, y + 1.0, z + 0.81, 0.14, 0.22, 'z', true);
  // Muro del oeste hasta la torre delgada, con almenas; portón en el muro del frente.
  f.b.box(0.7, 0.75, 0.3, cv(STONE), x - 0.55, y, z + 0.62);
  merlons(f, x - 0.8, x - 0.3, y + 0.75, z + 0.62, 0.3);
  const gx = x + 0.55;
  const gz = z + 0.75 + 0.19;
  f.b.box(0.5, 0.64, 0.04, cv(TRIM), gx, y, gz).box(0.34, 0.52, 0.06, '#4A3426', gx, y, gz).box(0.12, 0.1, 0.07, cv(TRIM), gx, y + 0.6, gz);
  // Camino de lajas de la escalera a la puerta, con dos pilares de piedra.
  for (let i = 0; i < 2; i++) f.b.box(0.32, 0.03, 0.2, '#E3D2A8', gx - 0.12 - i * 0.3, y, MESA_FRONT - 0.12);
  for (const dx of [-0.36, 0.36]) f.b.box(0.08, 0.36, 0.08, cv(STONE_2), gx + dx, y, gz + 0.08).box(0.12, 0.1, 0.12, cv(TRIM), gx + dx, y + 0.36, gz + 0.08);
  // Cipreses sobre la mesa, al costado de los muros.
  farTree(f, 'copa', x - 1.75, y, z - 0.45, 0.38, 0.14);
}

/** Toda la esquina del castillo: mesa, escalera, cascada, peñascos y el detalle del castillo. */
export function menteCastle(f: Far, at: readonly [number, number, number]) {
  mesa(f);
  stair(f);
  waterfall(f);
  crags(f);
  castle(f, at[0], at[1], at[2]);
  // Matas y un pinito al borde de la mesa, de cara al claro.
  for (const [x, z, s] of [[-13.85, -12.45, 0.4], [-11.15, -12.5, 0.42]] as const) farTree(f, 'mata', x, MESA_TOP + 0.16, z, s, 0.08);
  farTree(f, 'pino', -14.65, MESA_TOP + 0.16, -13.3, 0.5, 0.15);
}
