import { house, randomCasa } from './ciudad-far-casas';
import { ARC, band, blendYaw, type Far, facing, onShore, stepU, toEye } from './ciudad-far-base';
import { arbol, bote, capilla, iglesia, pileta } from './ciudad-far-hitos';
import { alamo, vinedos } from './ciudad-far-vinedos';

/*
 * El pueblo de enfrente sube desde su malecón en terrazas de piedra que rodean
 * la esquina del lago, como un anfiteatro que mira a la cámara. Cada terraza
 * tiene su muro con grosor (el borde de arriba se ve como remate), su calle
 * empedrada adelante y, detrás, casas, huertos y árboles. Escalinatas suben
 * de una a otra; en la esquina, la plaza con su pileta frente a la iglesia; en
 * lo alto, andenes de cultivo y la capilla del mirador.
 */

/** Terrazas: dónde empieza su muro (metros tierra adentro) y a qué altura queda su piso. */
const STEPS = [
  { d: -0.35, y: 0.5 },
  { d: 1.8, y: 1.3 },
  { d: 4.7, y: 2.25 },
  { d: 7.6, y: 3.25 },
  { d: 10.5, y: 4.3 },
  { d: 13.4, y: 5.35 },
  { d: 16.3, y: 6.35 },
  { d: 18.7, y: 7.1 },
  { d: 20.8, y: 7.75 },
  { d: 22.7, y: 8.3 },
  { d: 24.6, y: 8.8 },
] as const;
/** Terrazas con casas (las de arriba son andenes de cultivo). */
const TOWN = 6;
const STONE = '#D6A46F';
const PAVE = '#F6D4A5';
const GRASS = '#86B865';
const CROPS = ['#9CC456', '#C9B45A', '#7DB04E', '#B6C873', '#A7B85A', '#8FBF63'] as const;
const SOIL = '#7A5634';
const PLAZA = { k: 1 as const, u0: -2.2, u1: ARC + 2.2 };
/** Dónde suben las escalinatas (a lo largo de la orilla). */
const LADDERS = [-16.5, -9.2, -3.6, ARC + 3.4, ARC + 9.6, ARC + 15.5];

/** Un tramo de terraza: su muro adelante va algo más adentro o afuera que el vecino. */
interface Tramo {
  u0: number;
  u1: number;
  front: number;
}

export function pueblo(f: Far) {
  const tramos = STEPS.map((_, k) => terrace(f, k));
  const ladders = LADDERS.map((u) => u + f.rnd(-0.8, 0.8));
  escalinataDelMirador(f, tramos);
  stairs(f, tramos, ladders);
  plaza(f, tramos);
  for (let k = 1; k < TOWN; k++) lots(f, k, tramos[k]!, ladders);
  andenes(f, tramos);
  waterfront(f);
  jardines(f, tramos, ladders);
  vinedos(f);
}

/** Dónde arranca la terraza `k` a lo largo de la orilla (más angosta cuanto más alta). */
function extent(f: Far, k: number): [number, number] {
  const shrink = k < TOWN ? k * 0.9 : 4 + (k - TOWN) * 2.2;
  return [-22 + shrink + f.rnd(-1.2, 1.2), ARC + 22 - shrink * 1.15 + f.rnd(-1.2, 1.2)];
}

function frontAt(tramos: Tramo[], u: number): number {
  return (tramos.find((t) => u >= t.u0 && u < t.u1) ?? tramos[tramos.length - 1]!).front;
}

/** Muro de piedra con su piso: calle y patio en el pueblo, sembrío en los andenes. */
function terrace(f: Far, k: number): Tramo[] {
  const { d, y } = STEPS[k]!;
  const next = STEPS[k + 1]?.d ?? d + 2.5;
  const [a, b] = extent(f, k);
  const out: Tramo[] = [];
  for (let u = a; u < b - 0.1; ) {
    const front = d + (k ? f.rnd(-0.35, 0.35) : 0);
    const u1 = Math.min(b, u + stepU(u, front + 1.5, f.rnd(3.4, 6)));
    const back = next + 0.9;
    band(f, u, u1, front, back, -0.7, y + 0.7, STONE);
    if (k === 0) band(f, u, u1, front + 0.3, back, y, 0.08, PAVE);
    else if (k < TOWN) {
      band(f, u, u1, front + 0.22, front + 1.2, y, 0.1, PAVE);
      band(f, u, u1, front + 1.2, back, y, 0.07, GRASS);
    } else band(f, u, u1, front + 0.22, back, y, 0.12, f.pick(CROPS));
    out.push({ u0: u, u1, front });
    u = u1;
  }
  return out;
}

/** Escalinatas que suben de terraza en terraza, adosadas al muro de arriba. */
function stairs(f: Far, tramos: Tramo[][], ladders: number[]) {
  for (const ju of ladders) {
    for (let k = 1; k < TOWN + 1; k++) {
      const t = tramos[k]!.find((s) => ju >= s.u0 && ju < s.u1);
      if (!t) continue;
      const rise = STEPS[k]!.y - STEPS[k - 1]!.y;
      for (let s = 0; s < 2; s++) {
        const d0 = t.front - 0.8 + s * 0.4;
        band(f, ju, ju + stepU(ju, d0, 0.9), d0, t.front + 0.25, STEPS[k - 1]!.y, (rise * (s + 1)) / 2 + 0.04, s ? PAVE : '#D2BF9C', true);
      }
    }
  }
}

/** La plaza: una terraza ancha y empedrada con su pileta, molles y la iglesia detrás. */
function plaza(f: Far, tramos: Tramo[][]) {
  const { k, u0, u1 } = PLAZA;
  const y = STEPS[k]!.y;
  for (let u = u0; u < u1; ) {
    const n = Math.min(u1, u + stepU(u, 3, 2.4));
    band(f, u, n, STEPS[k]!.d + 0.25, STEPS[k + 1]!.d + 0.6, y, 0.12, (Math.round(u * 3) & 1) === 0 ? '#E3D2AE' : '#D8C49E', true);
    u = n;
  }
  const mid = ARC / 2;
  const [px, pz] = onShore(3.35, mid);
  pileta(f, px, y + 0.12, pz);
  for (const u of [u0 + 0.9, u1 - 0.9]) {
    const [x, z] = onShore(3.6, u);
    arbol(f, 'molle', x, y + 0.12, z, 0.85);
  }
  // La iglesia de frente a la plaza (y a la cámara), sobre la terraza de atrás.
  const front = frontAt(tramos[k + 1]!, mid);
  const [cx, cz] = onShore(front + 1.6, mid);
  iglesia(f, cx, STEPS[k + 1]!.y, cz, blendYaw(facing(mid), toEye(cx, cz), 0.5));
}

/** Casas, huertos y árboles a lo largo de una terraza del pueblo. */
function lots(f: Far, k: number, tramos: Tramo[], ladders: number[]) {
  const y = STEPS[k]!.y;
  const a = tramos[0]!.u0 + 0.6;
  const b = tramos[tramos.length - 1]!.u1 - 0.6;
  const detail = k < 4 ? 2 : 1;
  for (let u = a + f.rnd(0, 1.2); u < b; ) {
    const front = frontAt(tramos, u);
    // Libres: la plaza, el frente de la iglesia y el pie de cada escalinata.
    const paso = tramoDelMirador(k);
    const busy = (u >= paso[0] - 0.85 && u <= paso[1] + 0.65) || (k === PLAZA.k && u > PLAZA.u0 - 1.2 && u < PLAZA.u1) || (k === PLAZA.k + 1 && u > ARC / 2 - 3.5 && u < ARC / 2 + 2.6);
    const ladder = ladders.find((l) => l - u > -0.7 && l - u < 2.9);
    if (busy || ladder !== undefined) {
      u = Math.max(u + stepU(u, front, 1.2), ladder === undefined ? u : ladder + 0.75);
      continue;
    }
    const roll = f.rnd(0, 1);
    // Las filas de atrás se tapan entre sí: menos casas y más árboles.
    if (roll < (k < 3 ? 0.43 : 0.22)) {
      const c = randomCasa(f, detail, f.pick(['casita', 'casita', 'alta'] as const));
      if (k === PLAZA.k + 1 && Math.abs(u - ARC / 2) < 7) c.portales = c.floors > 1 && f.chance(0.6);
      const span = c.w + f.rnd(0.25, 0.6);
      const um = u + stepU(u, front, span / 2);
      const [x, z] = onShore(front + 1.3 + c.dep / 2, um);
      const r = blendYaw(facing(um), toEye(x, z), 0.4) + f.rnd(-0.12, 0.12);
      house(f, x, y, z, r, c);
      if (f.chance(0.35)) {
        const [tx, tz] = onShore(front + 2.6 + c.dep / 2, um + stepU(um, front, c.w / 2 + 0.2));
        arbol(f, f.pick(['cipres', 'frutal', 'molle'] as const), tx, y, tz, f.rnd(0.7, 0.95));
      }
      u = um + stepU(um, front, span / 2);
    } else if (roll < 0.86) {
      huerto(f, u, front + 1.3, y);
      u += stepU(u, front, 2.85);
    } else {
      const [x, z] = onShore(front + 1.9, u + stepU(u, front, 0.6));
      arbol(f, f.pick(['cipres', 'molle', 'sauce'] as const), x, y, z, f.rnd(0.75, 1));
      u += stepU(u, front, 1.3);
    }
  }
}

/** Huerto con tierra, surcos verdes, cerco de palos y un frutal. */
function huerto(f: Far, u: number, d: number, y: number) {
  const len = 2.6;
  const u1 = u + stepU(u, d, len);
  band(f, u, u1, d, d + 1.4, y, 0.09, SOIL, true);
  const crop = f.pick(['#DDA947', '#A9C654', '#C678A2', '#EACB60'] as const);
  for (let i = 0; i < 2; i++) {
    const start = u + (u1 - u) * 0.06;
    const end = u + (u1 - u) * (i ? 0.83 : 0.94);
    const row = d + 0.14 + i * 0.61;
    band(f, start, end, row, row + 0.47, y + 0.09, 0.35, '#78A347', true);
    band(f, start, end, row, row + 0.4, y + 0.42, 0.18, crop, true);
  }
  band(f, u, u1, d - 0.05, d + 0.02, y, 0.32, '#8A6A47', true);
  const [x, z] = onShore(d + 1.1, u1 - (u1 - u) * 0.15);
  if (f.chance(0.56)) alamo(f, d + 1.1, u1 - (u1 - u) * 0.15, y, f.rnd(2.6, 4.2));
  else arbol(f, 'molle', x, y, z, f.rnd(1.0, 1.35));
}

/** Andenes de arriba: sembríos de colores, alguna casita de chacra, eucaliptos y la capilla. */
function andenes(f: Far, tramos: Tramo[][]) {
  for (let k = TOWN; k < STEPS.length; k++) {
    const y = STEPS[k]!.y;
    const [left, right] = tramoDelMirador(k);
    for (const t of tramos[k]!) {
      if (t.u1 > left - 0.4 && t.u0 < right + 0.4) continue;
      if (f.chance(0.14)) {
        const um = (t.u0 + t.u1) / 2;
        const [x, z] = onShore(t.front + 1.2, um);
        house(f, x, y, z, blendYaw(facing(um), toEye(x, z), 0.4), randomCasa(f, 1, 'casita'));
      } else if (f.chance(0.45)) {
        const [x, z] = onShore(t.front + 1.0, t.u0 + (t.u1 - t.u0) * f.rnd(0.2, 0.8));
        arbol(f, f.pick(['eucalipto', 'molle', 'cipres'] as const), x, y, z, f.rnd(0.8, 1.1));
      }
    }
  }
  const top = STEPS.length - 1;
  const u = ARC * 0.42;
  const [x, z] = onShore(frontAt(tramos[top]!, u) + 1.4, u);
  capilla(f, x, STEPS[top]!.y + 0.12, z, blendYaw(facing(u), toEye(x, z), 0.6));
}

/** El malecón del pueblo: muelle de tablones y botes amarrados en el agua. */
function waterfront(f: Far) {
  const pier = -6.5;
  for (let i = 0; i < 6; i++) {
    const d = -0.4 - i * 0.45;
    band(f, pier, pier + 1.1, d - 0.45, d, 0.32, 0.08, i % 2 ? '#8B5E34' : '#A87A4C', true);
  }
  for (const [u, d, c] of [[-5.2, -1.3, '#E5484D'], [-8.1, -1.0, '#2E9E5B'], [-12.6, -0.9, '#F2B233'], [ARC + 6.5, -1.0, '#2D6FD6'], [ARC + 12, -1.1, '#E8643C']] as const) {
    const [x, z] = onShore(d, u);
    bote(f, x, z, facing(u) + f.rnd(-0.4, 0.4), c);
  }
}

/** Bordes floridos y cultivos que siguen los quiebres del muro; las bocas de escalera quedan libres. */
function jardines(f: Far, tramos: Tramo[][], ladders: number[]) {
  const flowers = ['#F4B445', '#E6628B', '#B67EC4', '#E88B52'];
  // Los grupos enmarcan la plaza sin ocultar la pileta ni la portada.
  for (const u of [PLAZA.u0, PLAZA.u1]) {
    alamo(f, 2.8, u, STEPS[PLAZA.k].y + 0.12, 3.55);
    alamo(f, 3.6, u + 0.8, STEPS[PLAZA.k].y + 0.12, 2.7);
  }
  for (let k = 1; k < tramos.length; k++) {
    const { y } = STEPS[k]!;
    for (const [i, t] of tramos[k]!.entries()) {
      const du = t.u1 - t.u0;
      const a = t.u0 + du * 0.10;
      const b = t.u1 - du * 0.12;
      if (ladders.some(u => u >= a - 0.8 && u <= b)) continue;
      const [left, right] = tramoDelMirador(k);
      if (b > left - 0.4 && a < right + 0.4) continue;
      if (k === PLAZA.k && a < PLAZA.u1 && b > PLAZA.u0) continue;
      const d = t.front;
      band(f, a, b, d - 0.04, d + 0.30, y, 0.12, '#F4D2A0', true);
      const crop = k >= TOWN;
      const width = crop ? 0.52 : 0.27;
      const tone = flowers[(i + 2 * k) % flowers.length]!;
      for (let row = 0; row < (crop ? 2 : 1); row++) {
        const depth = d + 0.17 + row * 0.75;
        band(f, a, b, depth, depth + width, y + 0.09, 0.27, crop ? '#8FA948' : '#588541', true);
        for (const offset of [0.13, 0.52, 0.76]) {
          const start = a + (b - a) * offset;
          band(f, start, start + (b - a) * 0.14, depth, depth + width, y + 0.36, 0.15, tone, true);
        }
      }
      // Árboles juntos en los extremos de las fajas, con alturas escalonadas.
      if (crop && (i + k) % 5 === 0) {
        for (const [offset, scale] of [[0.2, 1.55], [0.7, 1.2]] as const) {
          alamo(f, d + 1.65, a + (b - a) * offset, y + 0.12, 2.9 * scale);
        }
      }
    }
  }

  // Reflejos cortos al pie de las casas. La esquina queda libre para los veleros.
  for (const base of [-34, ARC + 1.6]) {
    for (let i = 0; i < 26; i++) {
      const u = base + i * 1.22;
      const depth = -1.85 - 0.85 * Math.sin(i * 1.41);
      const [x, z] = onShore(depth, u);
      f.fine(0.64 + 0.32 * Math.cos(i), 0.018, 0.13, '#82C8CA', x, 0.055, z, facing(u));
      if (i % 3 !== 0) {
        const [gx, gz] = onShore(depth - 0.44 - 0.3 * Math.sin(i), u + 0.22);
        f.fine(0.38, 0.015, 0.075, '#F5DBAA', gx, 0.054, gz, facing(u));
      }
    }
  }
}

/** En cada terraza el camino gira hacia el siguiente tramo antes de volver a subir. */
const giroDelMirador = (k: number) => 0.15 + 1.65 * Math.sin(k * 0.88 - 0.7);
function tramoDelMirador(k: number): [number, number] {
  const a = giroDelMirador(k);
  const b = giroDelMirador(k + 1);
  return [Math.min(a, b), Math.max(a, b)];
}

function escalinataDelMirador(f: Far, tramos: Tramo[][]) {
  for (let k = 1; k < STEPS.length; k++) {
    const u = giroDelMirador(k);
    const wall = frontAt(tramos[k]!, u);
    const low = STEPS[k - 1]!.y + 0.14;
    const high = STEPS[k]!.y + 0.17;
    const width = stepU(u, wall, 0.95);
    for (let n = 0; n < 4; n++) {
      const front = wall - 1.24 + n * 0.32;
      band(f, u - width / 2, u + width / 2, front, front + 0.34, low, (high - low) * (n + 1) / 4, n % 2 ? '#F9DDB0' : '#EEC799', true);
    }
    const [left, right] = tramoDelMirador(k);
    band(f, left - width / 2, right + width / 2, wall - 0.02, wall + 0.8, high - 0.06, 0.1, '#F5D2A0', true);
    const next = tramos[k + 1];
    if (next) {
      const turn = giroDelMirador(k + 1);
      const end = frontAt(next, turn) - 1.24;
      if (end > wall + 0.72) band(f, turn - width / 2, turn + width / 2, wall + 0.72, end, high - 0.07, 0.1, '#F5D2A0', true);
    }
  }
}
