import { type Coast, flight, QUAY, SH } from './digital-background-coast';
import { cypress, olive, umbrellaPine } from './digital-background-terrain';

/*
 * Casas y edificios de la otra orilla. Cada una mira a la cámara (+z) y solo
 * tiene detalle en el frente y en el costado que se ve. Se arman por calles
 * sobre las terrazas, pegadas o con pasajes, de alturas, retiros, colores y
 * techos distintos; los callejones llevan escalinata y a veces un arco.
 */

type Roof = 'gableX' | 'gableZ' | 'hip' | 'flat' | 'tower';
type Panes = 'shutter' | 'framed' | 'arched';

interface Home {
  x: number;
  /** Frente de la fachada. */
  z: number;
  /** Piso de la planta baja. */
  y: number;
  w: number;
  d: number;
  floors: number;
  wall: string;
  roof: Roof;
  panes: Panes;
  shutter: string;
  /** Planta baja: tienda con toldo, soportal o solo puerta. */
  ground: 'shop' | 'arcade' | 'door';
  /** Piso con balcón corrido (0 = ninguno). */
  balcony: number;
  vines: boolean;
  /** 1: lejos, ventanas sin postigos ni dintel. */
  lod: 0 | 1;
}

/** La cámara mira desde x ≈ 1.2: de las casas a su derecha se ve el costado izquierdo, y al revés. */
const CAMERA_X = 1.2;
const FLOOR = 1.5;
const GROUND = 1.9;
const PITCH = 0.47;

const top = (h: Home) => h.y + GROUND + (h.floors - 1) * FLOOR + 0.2;

export function house(c: Coast, h: Home, sideFrom = -Infinity) {
  const { x, z, y, w, d } = h;
  const cz = z - d / 2;
  const t = top(h);
  c.box(w, t - y + 1.2, d, h.wall, x, y - 1.2, cz);
  c.box(w + 0.04, 0.45, d + 0.04, SH.plinth, x, y, cz);
  if (h.lod === 0 && h.floors > 1) c.box(w + 0.05, 0.1, d + 0.05, SH.cornice, x, y + GROUND - 0.1, cz);
  groundFloor(c, h);
  const cols = Math.max(1, Math.floor(w / 1.3));
  for (let f = 1; f < h.floors; f++) {
    const fy = y + GROUND + (f - 1) * FLOOR;
    const balcony = f === h.balcony;
    for (let i = 0; i < cols; i++) {
      const wx = x - w / 2 + ((i + 0.5) * w) / cols;
      if (balcony) pane(c, h, wx, fy + 0.05, z, 1.2);
      else pane(c, h, wx, fy + 0.42, z, 0.82);
    }
    if (balcony) {
      c.box(w * 0.86, 0.12, 0.55, SH.sill, x, fy - 0.02, z + 0.27).box(w * 0.86, 0.5, 0.05, SH.rail, x, fy + 0.1, z + 0.52);
      if (c.chance(0.7)) c.box(0.26, 0.26, 0.26, c.chance(0.5) ? SH.pink : SH.leaf, x - w * 0.3, fy + 0.1, z + 0.36);
    }
    // Ventana del costado que mira a la cámara, si asoma sobre la casa vecina.
    const sx = x < CAMERA_X ? x + w / 2 + 0.02 : x - w / 2 - 0.02;
    if (Math.abs(x - CAMERA_X) > 3 && fy + 0.4 > sideFrom) {
      if (c.chance(0.25)) c.glow(0.05, 0.8, 0.55, sx, fy + 0.42, cz);
      else c.box(0.05, 0.8, 0.55, SH.glass, sx, fy + 0.42, cz);
    }
  }
  if (h.vines) {
    const vx = x + (x < CAMERA_X ? 1 : -1) * (w / 2 - 0.35);
    c.box(0.62, Math.min(2.6, t - y - 0.8), 0.14, SH.pink, vx, y + 0.5, z + 0.05).box(0.42, 0.6, 0.18, SH.leaf, vx, y + 0.3, z + 0.06);
  }
  roof(c, h, t);
}

/** Ventana: postigos, marco o arco; alféizar siempre. Una de cada cuatro, encendida. */
function pane(c: Coast, h: Home, x: number, y: number, z: number, gh: number) {
  const gw = 0.58;
  if (h.lod === 0 && h.panes === 'shutter') c.box(1.04, gh + 0.04, 0.03, h.shutter, x, y - 0.02, z);
  if (h.lod === 0 && h.panes === 'framed') c.box(0.84, gh + 0.22, 0.03, SH.frame, x, y - 0.11, z);
  if (c.chance(0.24)) c.glow(gw, gh, 0.05, x, y, z);
  else c.box(gw, gh, 0.05, SH.glass, x, y, z);
  if (h.panes === 'arched') c.box(gw * 0.56, 0.16, 0.05, SH.glass, x, y + gh, z);
  c.box(gw + 0.24, 0.1, 0.3, SH.sill, x, y - 0.1, z + 0.1);
  if (h.lod === 0 && h.panes === 'framed') c.box(0.92, 0.12, 0.2, SH.frame, x, y + gh + 0.04, z + 0.06);
}

function groundFloor(c: Coast, h: Home) {
  const { x, z, y, w } = h;
  if (h.ground === 'arcade') {
    // Soportal: arcos oscuros entre pilares, con su imposta clara.
    const n = Math.max(2, Math.round(w / 1.25));
    for (let i = 0; i < n; i++) c.box((w / n) * 0.66, 1.3, 0.05, SH.shade, x - w / 2 + ((i + 0.5) * w) / n, y + 0.12, z);
    c.box(w + 0.04, 0.14, 0.12, SH.frame, x, y + 1.48, z + 0.03);
    return;
  }
  const dx = w > 2.6 ? x - w / 2 + 0.75 : x;
  c.box(0.72, 1.45, 0.05, c.pick(SH.doors), dx, y, z).box(0.92, 0.14, 0.16, SH.frame, dx, y + 1.45, z + 0.05);
  if (w <= 2.6) return;
  const sx = dx + 0.55 + Math.min(1.4, w - 1.9) / 2;
  const sw = Math.min(1.4, w - 1.9);
  if (h.ground === 'shop') {
    c.glow(sw, 0.95, 0.05, sx, y + 0.4, z);
    const n = Math.max(3, Math.round((sw + 0.3) / 0.36));
    const color = c.pick(SH.awnings);
    for (let i = 0; i < n; i++) c.tilt((sw + 0.3) / n, 0.05, 0.72, i % 2 ? SH.frame : color, sx - (sw + 0.3) / 2 + ((i + 0.5) * (sw + 0.3)) / n, y + 1.62, z + 0.32, 0.38, 0, 0);
  } else if (h.lod === 0) pane(c, h, sx, y + 0.5, z, 0.82);
}

function roof(c: Coast, h: Home, t: number) {
  const { x, z, w, d } = h;
  const cz = z - d / 2;
  const color = c.pick(SH.roofs);
  const ov = 0.22;
  c.box(w + 0.16, 0.14, d + 0.16, SH.cornice, x, t - 0.14, cz);
  if (h.roof === 'gableX') {
    // Cumbrera a lo ancho: la cámara ve el faldón delantero.
    const run = d / 2 + ov;
    const rise = (d / 2) * Math.tan(PITCH);
    for (const s of [1, -1]) c.tilt(w + 2 * ov, 0.16, run / Math.cos(PITCH), color, x, t + rise / 2 + 0.06, cz + (s * run) / 2, s * PITCH, 0, 0);
    c.box(w + 0.3, 0.14, 0.3, '#A9502F', x, t + rise - 0.04, cz);
    gableFill(c, h, t, d, 'x');
    chimney(c, h, x + w * 0.28, cz - d * 0.22, t + rise * 0.55);
  } else if (h.roof === 'gableZ') {
    // Hastial hacia la cámara: triángulo con su óculo.
    const run = w / 2 + ov;
    const rise = (w / 2) * Math.tan(PITCH);
    for (const s of [1, -1]) c.tilt(run / Math.cos(PITCH), 0.16, d + 2 * ov, color, x + (s * run) / 2, t + rise / 2 + 0.06, cz, 0, 0, -s * PITCH);
    c.box(0.3, 0.14, d + 0.3, '#A9502F', x, t + rise - 0.04, cz);
    gableFill(c, h, t, w, 'z');
    c.box(0.34, 0.34, 0.05, SH.glass, x, t + rise * 0.3, z);
    if (c.chance(0.6)) chimney(c, h, x - w * 0.25, cz - d * 0.3, t + rise * 0.4);
  } else if (h.roof === 'hip' || h.roof === 'tower') {
    // Tejado a cuatro aguas en gradas (en la torre, más empinado y con remate).
    const steep = h.roof === 'tower' ? 0.42 : 0.26;
    [1, 0.66, 0.34].forEach((k, i) => c.box((w + 0.4) * k, steep, (d + 0.4) * k, i % 2 ? SH.roofs[1] : color, x, t + i * steep, cz));
    if (h.roof === 'tower') c.box(0.14, 0.5, 0.14, SH.rail, x, t + 3 * steep, cz);
    else chimney(c, h, x - w * 0.3, cz - d * 0.2, t + 0.2);
  } else flatRoof(c, h, t);
}

/** Muro del triángulo bajo el tejado, en dos gradas (se ve por el costado o por el frente). */
function gableFill(c: Coast, h: Home, t: number, span: number, ridge: 'x' | 'z') {
  const rise = (span / 2) * Math.tan(PITCH);
  const cz = h.z - h.d / 2;
  // Gradas inscritas en el triángulo: no asoman por encima de los faldones.
  for (const [k, y, hk] of [[0.6, 0, 0.4], [0.3, 0.4, 0.3]] as const) {
    if (ridge === 'x') c.box(h.w, rise * hk, span * k, h.wall, h.x, t + rise * y, cz);
    else c.box(span * k, rise * hk, h.d, h.wall, h.x, t + rise * y, cz);
  }
}

function chimney(c: Coast, h: Home, x: number, z: number, y: number) {
  if (!c.chance(0.75)) return;
  c.box(0.36, 0.95, 0.36, h.wall, x, y, z).box(0.5, 0.1, 0.5, '#8C6E5A', x, y + 0.95, z);
}

/** Azotea con pretil y lo que hay arriba: pérgola, tanque, antena, plantas o la caseta de la escalera. */
function flatRoof(c: Coast, h: Home, t: number) {
  const { x, z, w, d, wall } = h;
  const cz = z - d / 2;
  c.box(w + 0.05, 0.42, 0.14, wall, x, t, z - 0.07).box(w + 0.05, 0.42, 0.14, wall, x, t, z - d + 0.07);
  for (const s of [-1, 1]) c.box(0.14, 0.42, d, wall, x + s * (w / 2 - 0.07), t, cz);
  const items = [0, 1, 2, 3, 4];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(c.rnd(0, i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  for (const [n, item] of items.slice(0, w > 4 ? 3 : 2).entries()) {
    const ix = x - w / 2 + ((n + 0.5) * w) / (w > 4 ? 3 : 2);
    const iz = cz - c.rnd(0, d * 0.2);
    if (item === 0) {
      c.box(0.1, 1.1, 0.1, SH.trunk, ix - 0.55, t, iz + 0.5).box(0.1, 1.1, 0.1, SH.trunk, ix + 0.55, t, iz + 0.5);
      c.box(1.4, 0.1, 1.2, '#A0703F', ix, t + 1.1, iz).box(1.1, 0.16, 0.9, SH.leaf, ix + 0.1, t + 1.2, iz - 0.1);
    } else if (item === 1) c.box(0.62, 0.55, 0.62, '#E8EEF2', ix, t, iz).box(0.66, 0.08, 0.66, SH.azul, ix, t + 0.55, iz);
    else if (item === 2) {
      c.box(0.07, 1.3, 0.07, SH.rail, ix, t, iz).box(0.6, 0.06, 0.06, SH.rail, ix, t + 1.05, iz);
      c.tilt(0.5, 0.5, 0.06, '#F2F4F6', ix + 0.5, t + 0.65, iz, -0.5, 0.4, 0);
    } else if (item === 3) c.box(0.4, 0.4, 0.4, SH.leaf, ix, t, iz).box(0.3, 0.2, 0.3, SH.pink, ix + 0.05, t + 0.38, iz);
    else c.box(1.1, 0.95, 1.0, wall, ix, t, iz - 0.2).box(0.42, 0.75, 0.04, SH.doors[0], ix, t, iz + 0.32);
  }
}

/** Calle de casas sobre una terraza, de x0 a x1, con callejones en `alleys` ([x0, x1] libres). */
export function street(c: Coast, x0: number, x1: number, zf: number, y: number, o: { floors: readonly [number, number]; lod: 0 | 1; ground: Home['ground']; alleys?: readonly (readonly [number, number])[]; depth?: number }) {
  let x = x0;
  let prev: { roof: Roof; wall: string; top: number; x1: number } | undefined;
  while (x < x1 - 2.2) {
    const alley = o.alleys?.find(([a0, a1]) => x < a1 && x + 2.2 > a0);
    if (alley) {
      x = alley[1];
      prev = undefined;
      continue;
    }
    const tower = c.chance(0.12);
    const flatBlock = !tower && o.lod === 0 && c.chance(0.16);
    const next = o.alleys?.find(([a0]) => a0 >= x)?.[0] ?? Infinity;
    const w = Math.min(tower ? c.rnd(2.1, 2.5) : flatBlock ? c.rnd(4.4, 5.6) : c.rnd(2.6, 4.2), Math.min(x1, next) - x);
    if (w < 2.0) break;
    const floors = tower ? o.floors[1] + 1 : flatBlock ? Math.max(3, o.floors[1]) : Math.round(c.rnd(o.floors[0], o.floors[1]));
    const roofs: Roof[] = tower ? ['tower'] : flatBlock ? ['flat'] : ['gableX', 'gableZ', 'hip', 'flat', 'gableX'];
    let roofType = c.pick(roofs);
    if (prev && roofType === prev.roof && !tower) roofType = c.pick(roofs.filter((r) => r !== prev!.roof));
    const wi = Math.floor(c.rnd(0, SH.walls.length));
    const wall = SH.walls[SH.walls[wi] === prev?.wall ? (wi + 3) % SH.walls.length : wi]!;
    const home: Home = {
      x: x + w / 2,
      z: zf - c.rnd(0.2, 1.0),
      y,
      w,
      d: Math.min(o.depth ?? 3.6, c.rnd(2.6, 3.6)),
      floors,
      wall,
      roof: roofType,
      panes: c.pick(['shutter', 'shutter', 'framed', 'arched'] as const),
      shutter: c.pick(SH.shutters),
      ground: tower ? 'door' : o.ground === 'shop' && c.chance(0.35) ? 'arcade' : o.ground,
      balcony: floors > 2 && c.chance(flatBlock ? 0.9 : 0.45) ? 1 + Math.floor(c.rnd(0, floors - 1)) : 0,
      vines: c.chance(0.28),
      lod: o.lod,
    };
    house(c, home, prev && prev.x1 > x - 0.05 && home.x > CAMERA_X ? prev.top : -Infinity);
    if (flatBlock && floors > 3) {
      // Edificio de departamentos: un segundo balcón corrido.
      const fy = y + GROUND + (floors - 2) * FLOOR;
      c.box(w * 0.86, 0.12, 0.55, SH.sill, home.x, fy - 0.02, home.z + 0.27).box(w * 0.86, 0.5, 0.05, SH.rail, home.x, fy + 0.1, home.z + 0.52);
    }
    const gap = c.chance(0.55) ? 0 : c.chance(0.6) ? c.rnd(0.3, 0.6) : c.rnd(1.0, 1.5);
    if (gap >= 1.0 && x + w + gap < x1 - 2.2) {
      // Pasaje con arco y farolito entre dos casas.
      const ay = y + GROUND + 0.4;
      c.box(gap + 0.2, 0.55, 0.6, wall, x + w + gap / 2, ay, home.z - 0.4).glow(0.16, 0.2, 0.16, x + w + gap / 2, ay - 0.3, home.z - 0.2);
    }
    prev = { roof: roofType, wall, top: top(home), x1: x + w };
    x += w + gap;
  }
}

/** El barrio entero: calles por terraza, escalinatas por los callejones y jardines entre casas. */
export function town(c: Coast) {
  street(c, 3.8, 34, -56.0, QUAY, { floors: [3, 4], lod: 0, ground: 'shop', alleys: [[8.6, 10.4], [19.4, 21.6]] });
  street(c, 4.2, 8.4, -60.2, 0.9, { floors: [2, 3], lod: 0, ground: 'door' });
  street(c, 10.6, 20, -61.2, 1.4, { floors: [2, 3], lod: 0, ground: 'door', alleys: [[15.2, 16.4]] });
  street(c, 22, 32, -60.2, 0.7, { floors: [2, 3], lod: 0, ground: 'door' });
  street(c, 3.6, 9.0, -66.2, 3.3, { floors: [2, 3], lod: 0, ground: 'door' });
  street(c, 10.6, 16.4, -66.7, 3.9, { floors: [2, 3], lod: 0, ground: 'door' });
  street(c, 18.2, 30, -66.2, 3.6, { floors: [2, 3], lod: 0, ground: 'door', alleys: [[23.4, 24.8]] });
  street(c, 5.0, 9.2, -72.2, 5.4, { floors: [2, 2], lod: 1, ground: 'door' });
  street(c, 19.2, 21.5, -73.2, 6.0, { floors: [2, 3], lod: 1, ground: 'door' });
  street(c, 23, 31, -72.7, 5.3, { floors: [2, 3], lod: 1, ground: 'door' });
  street(c, 9.5, 17, -80.2, 8.0, { floors: [1, 2], lod: 1, ground: 'door', alleys: [[12.4, 13.6]] });
  street(c, 19, 28, -79.2, 8.4, { floors: [2, 2], lod: 1, ground: 'door' });

  // Escalinata mayor: del paseo a la plaza de la iglesia por el callejón, con descansos en cada terraza.
  flight(c, 9.5, -59.6, QUAY, 1.4, 'z-', 1.3);
  flight(c, 9.8, -66.2, 1.4, 3.9, 'z-', 1.2);
  flight(c, 10.0, -72.0, 3.9, 6.0, 'z-', 1.1);
  // Escaleras de costado contra los muros, y la que sube del puerto a la primera terraza.
  flight(c, 0.4, -59.4, QUAY, 0.9, 'x+', 1.0);
  flight(c, 20.3, -60.6, QUAY, 0.7, 'x+', 1.0);
  flight(c, 17.0, -67.0, 1.4, 3.9, 'x+', 0.9);
  flight(c, 24.0, -66.4, 0.7, 3.6, 'z-', 1.0);
  flight(c, 13.0, -80.4, 6.0, 8.0, 'z-', 0.9);

  // Jardines entre casas y detrás: limoneros, cipreses y olivos de huerto.
  for (const [x, z, y, kind] of [
    [2.2, -62.6, 0.9, 0], [3.0, -64.8, 0.9, 1], [17.6, -64.5, 1.4, 2], [20.8, -64.6, 0.7, 1], [4.6, -69.6, 3.3, 0], [9.6, -70.5, 3.9, 1],
    [17.4, -70.4, 3.6, 2], [23.8, -70.2, 3.6, 1], [6.0, -76.8, 5.4, 2], [22.4, -76.4, 6.0, 1], [26.5, -76.8, 5.3, 0], [15.6, -83.8, 8.0, 1],
    [11.0, -83.6, 8.0, 2], [24.0, -84.2, 8.4, 0], [30.6, -63.8, 0.7, 2], [28.4, -70.8, 3.6, 1],
  ] as const) {
    if (kind === 0) umbrellaPine(c, x, z, y, 2.0);
    else if (kind === 1) cypress(c, x, z, y, 2.8);
    else olive(c, x, z, y);
  }
}
