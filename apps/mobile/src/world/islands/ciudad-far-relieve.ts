import { house, randomCasa } from './ciudad-far-casas';
import { ARC, band, blendYaw, type Far, facing, onShore, SHORE, toEye } from './ciudad-far-base';
import { arbol, bote, roca } from './ciudad-far-hitos';

/*
 * El paisaje alrededor del pueblo: playa con totora y piedras, un risco que
 * cae al lago por el oeste, chacras con su casita, la caleta del norte con su
 * caserío, lomas verdes detrás (con eucaliptos y peñas en la cresta), una
 * cadena media azul verdosa y, al fondo, picos de roca con nieve. Las fajas de
 * cultivo siguen la ladera cercana; detrás se abren pasos entre las crestas.
 */

const SAND = '#E8D3A2';
const MEADOW = '#7FB860';
const ROCK = '#8E8A82';
/** La orilla sigue más allá del pueblo hasta aquí por cada lado. */
const REACH = 60;

export function relieve(f: Far) {
  ground(f);
  cabos(f);
  beach(f);
  risco(f);
  chacras(f);
  caleta(f);
  lomas(f);
  cordillera(f);
}

/** Suelo de pradera bajo todo lo demás (más allá del agua, hasta la cordillera). */
function ground(f: Far) {
  const edge = SHORE - 0.8;
  f.box(edge + 120, 3.7, 120 + 34, MEADOW, (edge - 120) / 2, -3.3, (34 - 120) / 2);
  f.box(34 - edge, 3.7, edge + 120, MEADOW, (34 + edge) / 2, -3.3, (edge - 120) / 2);
}

/** Los dos cabos que cierran el lago a los costados de la isla: lomitas de pasto con peñas en la punta. */
function cabos(f: Far) {
  for (const [u0, dir] of [[-45.4, -1], [ARC + 45.4, 1]] as const) {
    for (let i = 0; i < 4; i++) {
      const a = u0 + dir * i * 3.6;
      const top = 0.7 + i * 0.55 + f.rnd(0, 0.4);
      band(f, Math.min(a, a + dir * 3.8), Math.max(a, a + dir * 3.8), -7.0 + i * 0.3, 1.2, -3.3, top + 3.3, f.pick([MEADOW, '#74AD58']));
      const [x, z] = onShore(f.rnd(-7, -1), a + dir * 0.3);
      roca(f, x, top * 0.6, z, f.rnd(0.9, 1.5));
      const [tx, tz] = onShore(f.rnd(-6, 0), a + dir * f.rnd(1, 3));
      arbol(f, f.pick(['molle', 'eucalipto'] as const), tx, top, tz, f.rnd(0.9, 1.2));
    }
  }
}

/** Playa de arena en tramos de ancho distinto, con piedras y matas de totora. */
function beach(f: Far) {
  for (let u = -REACH; u < ARC + REACH; ) {
    const len = f.rnd(3.5, 6.5);
    const u1 = u + (u > 0 && u < ARC ? len * 3 : len);
    band(f, u, u1, f.rnd(-1.0, -0.35), 1.6, -0.6, 0.98, SAND);
    const um = (u + u1) / 2;
    if (f.chance(0.45)) {
      const [x, z] = onShore(f.rnd(-0.5, 0.6), um);
      roca(f, x, 0.2, z, f.rnd(0.4, 0.8));
    }
    if (f.chance(0.35) && (um < -22 || um > ARC + 22)) {
      // Totora: tallos altos verdes y amarillos, en mata.
      for (let i = 0; i < 3; i++) {
        const [x, z] = onShore(f.rnd(-1.3, -0.7), um + f.rnd(-0.7, 0.7));
        f.fine(0.08, f.rnd(0.5, 0.85), 0.08, i % 2 ? '#9DB548' : '#C7C066', x, 0, z);
      }
    }
    u = u1;
  }
}

/** Risco del oeste: peñas apiladas que caen al agua, con pasto y árboles arriba. */
function risco(f: Far) {
  for (let u = -36; u < -21; u += f.rnd(0.9, 1.5)) {
    const tall = 3.6 - Math.abs(u + 28.5) * 0.28 + f.rnd(-0.5, 0.5);
    for (let lvl = 0; lvl < 3; lvl++) {
      const s = f.rnd(1.3, 2.1) - lvl * 0.25;
      const [x, z] = onShore(0.6 + lvl * 1.1 + f.rnd(-0.3, 0.3), u);
      roca(f, x, Math.max(0.2, tall * (lvl + 1) * 0.3), z, s, lvl === 2 ? '#9C968A' : f.pick([ROCK, '#7F7B74', '#A39C90']));
    }
    if (f.chance(0.6)) {
      const [x, z] = onShore(f.rnd(3.8, 6.5), u);
      f.box(f.rnd(1.6, 2.4), Math.max(0.5, tall + 0.6), f.rnd(1.6, 2.4), f.pick([MEADOW, '#74AD58']), x, 0, z, facing(u) + f.rnd(-0.3, 0.3));
      if (f.chance(0.6)) arbol(f, f.pick(['eucalipto', 'cipres', 'molle'] as const), x, Math.max(0.5, tall + 0.6), z, f.rnd(0.8, 1.05));
    }
  }
}

/** Chacras al oeste: sembríos de colores entre pircas, eucaliptos y casitas de campo. */
function chacras(f: Far) {
  for (let u = -REACH; u < -37; ) {
    const u1 = u + f.rnd(3, 6);
    let yard: [number, number] | null = null;
    for (let d = 2; d < 16; ) {
      const d1 = d + f.rnd(2, 3.5);
      const y = 0.4 + d * 0.32;
      band(f, u, u1, d, d1 + 0.3, -0.3, y + 0.3, f.pick(['#8EBB5A', '#B9B562', '#9FC46A', '#79AE55', '#C7B979']));
      band(f, u, u1, d - 0.06, d + 0.12, y, 0.22, '#A89C86', true);
      if (!yard && d1 - d > 2.4 && d > 3) yard = [d + 1.2, y];
      d = d1;
    }
    if (yard && f.chance(0.5)) {
      const um = (u + u1) / 2;
      const [x, z] = onShore(yard[0], um);
      house(f, x, yard[1], z, blendYaw(facing(um), toEye(x, z), 0.4), randomCasa(f, 1, 'casita'));
    }
    for (let i = 0; i < 2; i++) {
      const [x, z] = onShore(f.rnd(3, 14), f.rnd(u, u1));
      arbol(f, 'eucalipto', x, 0.4, z, f.rnd(0.9, 1.25));
    }
    u = u1;
  }
}

/** La caleta del norte: muelle corto, botes y un caserío en dos terrazas bajas. */
function caleta(f: Far) {
  const a = ARC + 27;
  for (const [d0, d1, y] of [[0.6, 3.5, 0.75], [3.5, 6.4, 1.55]] as const) {
    band(f, a - 1, a + 14, d0, d1 + 0.8, -0.6, y + 0.6, '#B7A283');
    band(f, a - 1, a + 14, d0 + 0.22, d1 + 0.8, y, 0.07, '#88B967');
    band(f, a - 1, a + 14, d0 - 0.04, d0 + 0.22, y, 0.1, '#C9B595', true);
  }
  let u = a;
  for (const [d, y] of [[1.9, 0.75], [4.8, 1.55], [1.9, 0.75], [4.8, 1.55], [1.9, 0.75], [4.8, 1.55], [1.9, 0.75]] as const) {
    const c = randomCasa(f, 2);
    const [x, z] = onShore(d + c.dep / 2 - 0.4, u + c.w / 2);
    house(f, x, y, z, blendYaw(0, toEye(x, z), 0.4) + f.rnd(-0.15, 0.15), c);
    u += c.w * 0.62 + f.rnd(0.4, 1);
  }
  for (const u0 of [a + 2, a + 9]) {
    const [x, z] = onShore(-1.0, u0);
    bote(f, x, z, f.rnd(-0.5, 0.5), f.pick(['#E5484D', '#2D6FD6', '#F2B233', '#2E9E5B']));
  }
  for (let i = 0; i < 6; i++) {
    const [x, z] = onShore(f.rnd(6.5, 9), a + f.rnd(-2, 15));
    arbol(f, f.pick(['molle', 'eucalipto', 'cipres'] as const), x, 0.4, z, f.rnd(0.85, 1.15));
  }
}

/** Loma: prisma tendido a lo largo de la orilla, con la cresta a `top`. */
function loma(f: Far, d: number, u: number, len: number, half: number, top: number, c: string) {
  const [x, z] = onShore(d, u);
  const a = half * Math.SQRT2;
  const turn = facing(u) + f.rnd(-0.18, 0.18);
  if (d > 33) {
    f.boxC(a, a, len, c, x, top - half, z, 0, turn + Math.PI / 2, Math.PI / 4);
    return;
  }
  // La ladera cercana se trabaja hasta su lomo: paños de siembra, pircas y taludes.
  const fields = ['#B8C55D', '#D9AA4B', c, '#BDD276'];
  const rise = half / fields.length;
  for (const [i, crop] of fields.entries()) {
    const depth = 2 * half * (1 - (i + 0.35) / fields.length);
    const y = top - half + i * rise;
    const w = len * (1 - i * 0.07);
    f.box(w, i ? rise : rise + y + 0.65, depth, i % 2 ? '#B89568' : '#A9A36D', x, i ? y : -0.65, z, turn);
    f.box(w + 0.05, 0.24, depth + 0.06, crop, x, y + rise - 0.12, z, turn);
  }
}

/** Lomas verdes detrás del pueblo y de las chacras, en dos filas, con árboles y peñas en la cresta. */
function lomas(f: Far) {
  for (const [d, h0, h1, tone] of [[30, 9.5, 11.6, ['#6FA957', '#78AF5C', '#659F52']], [38, 11.2, 13.6, ['#5F9A63', '#6A9F6C', '#58906A']]] as const) {
    for (let u = -REACH - 4; u < ARC + REACH + 4; ) {
      const len = f.rnd(9, 15);
      const du = u > 0 && u < ARC ? len * 0.25 : len * 0.62;
      const top = f.rnd(h0, h1);
      loma(f, d + f.rnd(-2, 2), u + du / 2, len, f.rnd(7, 10), top, f.pick(tone));
      if (d < 35) {
        // Cresta: una peña y un grupo de eucaliptos rompen la línea.
        const [x, z] = onShore(d - f.rnd(0.5, 1.5), u + du / 2);
        if (f.chance(0.5)) roca(f, x, top - 1.2, z, f.rnd(1.2, 2.2), '#9A958A');
        for (let i = 0; i < 2; i++) {
          const [tx, tz] = onShore(d - f.rnd(1.5, 4.5), u + f.rnd(0, du));
          arbol(f, 'eucalipto', tx, top - f.rnd(1.6, 3.4), tz, f.rnd(1.1, 1.5));
        }
      }
      u += du;
    }
  }
}

/** Dos crestas que rodean el valle. Las secciones contiguas comparten sus extremos;
 * cada hombro recibe un ancho y una altura distintos para abrir pasos entre los macizos. */
function cordillera(f: Far) {
  for (const [d, reach, stride] of [[49, 69, 3.5], [72, 85, 3.8]] as const) {
    const lejos = d > 60;
    const rock = lejos
      ? ['#8FA5B6', '#87A0BB', '#8998B8', '#A59EB7', '#C8B5C0']
      : ['#729C7F', '#7FAA88', '#87AC94', '#8DB29C', '#A7C0A3'];
    let u = -reach;
    let along = 0;
    while (u < ARC + reach) {
      // En el ángulo el arco real aumenta con la distancia a la ribera.
      const edge = u < 0 ? 0 : u < ARC ? ARC : ARC + reach;
      const next = Math.min(edge, u + (u >= 0 && u < ARC ? stride * 7 / d : stride));
      const spine = 0.6 * Math.sin(along * 0.041) + 0.4 * Math.sin(along * 0.116 + 1.5);
      const folds = Math.abs(Math.sin(along * 0.19 + 1.1));
      const height = (lejos ? 11.6 : 8.0) + spine * (lejos ? 5 : 3.4) + folds * 1.3;
      const back = d + 3 * Math.sin(along * 0.074);
      const tiers = 5;
      for (let i = 0; i < tiers; i++) {
        const width = (tiers - i) * (lejos ? 1.95 : 1.5);
        const y = -0.65 + i * (height + 0.65) / tiers;
        const snow = lejos && i === tiers - 1 && height > 15.1;
        band(f, u, next, back - width, back + width, y, (height + 0.65) / tiers, snow ? '#E6EBF1' : rock[i]!);
      }
      along += stride;
      u = next;
    }
  }
}
