import { type Coast, flight, QUAY, SEA, SH } from './digital-background-coast';
import { cypress, groundAt, KNOLL, olive } from './digital-background-terrain';
import { house } from './digital-background-town';

/*
 * Lo que se reconoce de lejos en la otra orilla: el malecón con sus palmeras y
 * un quiosco de toldo azul y blanco como el pabellón de la plaza, el rompeolas
 * con su farol a la entrada del puerto, la iglesia con campanario y cúpula
 * turquesa en lo alto del barrio, el mirador redondo en el promontorio y, en la
 * bahía, veleros a distintas distancias que dan la medida del agua.
 */

const Q = Math.PI / 4;

/** Prisma octogonal: dos cajas cruzadas. `y` es la base. */
function octagon(c: Coast, x: number, y: number, z: number, s: number, h: number, color: string) {
  c.box(s, h, s, color, x, y, z).tilt(s, h, s, color, x, y + h / 2, z, 0, Q, 0);
}

export function landmarks(c: Coast) {
  promenade(c);
  harbor(c);
  church(c);
  rotunda(c);
  hilltop(c);
  bay(c);
}

/** Malecón: muro con su base mojada, pretil con pilastras, faroles, palmeras, quiosco y botes amarrados. */
function promenade(c: Coast) {
  const x0 = -1;
  const x1 = 34;
  const mx = (x0 + x1) / 2;
  c.box(x1 - x0, 0.45, 0.08, SH.wet, mx, SEA - 0.1, -51.96).box(x1 - x0 + 0.1, 0.16, 0.44, SH.cornice, mx, QUAY - 0.12, -52.16);
  c.box(x1 - x0 - 3.2, 0.48, 0.22, '#EFE4CD', mx + 1.6, QUAY, -52.3);
  for (let px = x0 + 3.6; px < x1; px += 3.5) c.box(0.34, 0.74, 0.34, SH.cornice, px, QUAY, -52.3);
  for (let px = x0 + 4.6; px < x1; px += 4.4) c.box(0.1, 2.0, 0.1, SH.rail, px, QUAY, -52.75).glow(0.28, 0.32, 0.28, px, QUAY + 2.0, -52.75);
  for (const [px, h] of [[6.6, 2.8], [12.0, 3.1], [17.6, 2.7], [23.0, 3.2], [28.6, 2.9]] as const) palm(c, px, QUAY, -53.7, h);
  // Quiosco del malecón: el mismo toldo a rayas que el pabellón de los Mensajes.
  const kx = 14.8;
  const kz = -54.2;
  c.box(3.2, 0.2, 2.2, SH.pave, kx, QUAY, kz);
  for (const [dx, dz] of [[-1.4, 0.9], [1.4, 0.9], [-1.4, -0.9], [1.4, -0.9]] as const) c.box(0.14, 2.1, 0.14, '#FFFFFF', kx + dx, QUAY + 0.2, kz + dz);
  for (let i = 0; i < 7; i++) c.tilt(0.48, 0.07, 2.5, i % 2 ? '#FFFFFF' : SH.azul, kx - 1.44 + i * 0.48, QUAY + 2.42, kz + 0.1, 0.2, 0, 0);
  c.box(3.4, 0.16, 0.12, SH.azul, kx, QUAY + 2.12, kz + 1.22).box(0.5, 0.4, 0.06, '#FFFFFF', kx, QUAY + 2.62, kz + 1.3);
  for (const dx of [-0.7, 0.7]) c.box(0.5, 0.06, 0.5, '#FFFFFF', kx + dx, QUAY + 0.85, kz).box(0.08, 0.65, 0.08, SH.rail, kx + dx, QUAY + 0.2, kz);
  // Bajada al agua y botes de colores amarrados.
  flight(c, 33.2, -51.3, SEA - 0.1, QUAY, 'x-', 0.9);
  for (const [bx, color] of [[1.6, '#F08A3C'], [3.6, '#FFFFFF'], [5.5, SH.turq], [26.0, SH.azul], [28.2, '#E0479E']] as const) {
    c.box(1.6, 0.36, 0.62, color, bx, SEA - 0.06, -50.9).box(1.3, 0.06, 0.46, '#A0703F', bx, SEA + 0.26, -50.9).box(0.34, 0.3, 0.5, color, bx + 0.9, SEA + 0.02, -50.9);
  }
}

/** Palmera del malecón: tronco que se inclina y hojas que caen. */
export function palm(c: Coast, x: number, y: number, z: number, h: number) {
  for (let k = 0; k < 4; k++) c.box(0.24, h / 4, 0.24, k % 2 ? '#9A6A43' : SH.trunk, x + k * 0.07, y + (k * h) / 4, z);
  const tx = x + 0.3;
  c.box(0.5, 0.32, 0.5, '#3E8E45', tx, y + h, z);
  for (const s of [-1, 1]) {
    c.tilt(1.5, 0.12, 0.42, '#4CAF50', tx + s * 0.75, y + h + 0.05, z, 0, 0, s * -0.42);
    c.tilt(0.42, 0.12, 1.4, '#43A047', tx, y + h + 0.05, z + s * 0.7, s * 0.42, 0, 0);
  }
}

/** Rompeolas con escollera y su farol; la capitanía con reloj y bandera en la plaza del puerto. */
function harbor(c: Coast) {
  const bx = -1.6;
  const top = QUAY - 0.3;
  c.box(2.0, top - SEA + 0.4, 9.0, SH.wall, bx, SEA - 0.4, -47.5).box(1.8, 0.06, 8.8, SH.pave, bx, top, -47.5);
  for (let i = 0; i < 8; i++) {
    const s = c.rnd(0.7, 1.1);
    c.tilt(s, s * 0.8, s, i % 2 ? SH.rock2 : '#A8A094', bx - 1.15 - c.rnd(0, 0.4), SEA + 0.1, -44 - i * 1.0, c.rnd(-0.3, 0.3), c.rnd(0, 1.5), c.rnd(-0.3, 0.3));
  }
  // Farol: blanco con franjas turquesa, como el faro de la isla pero más chico y lejos.
  const fz = -43.6;
  c.box(2.2, 0.5, 2.2, SH.rock2, bx, top, fz);
  for (let i = 0; i < 5; i++) c.box(1.0 - i * 0.04, 0.9, 1.0 - i * 0.04, i % 2 ? SH.deep : '#FFFFFF', bx, top + 0.5 + i * 0.9, fz);
  const gy = top + 5.0;
  c.box(1.5, 0.14, 1.5, SH.rail, bx, gy, fz).glow(0.7, 0.72, 0.7, bx, gy + 0.14, fz, '#FFE7A0');
  c.box(0.95, 0.24, 0.95, '#C9653D', bx, gy + 0.86, fz).box(0.5, 0.24, 0.5, '#C9653D', bx, gy + 1.1, fz).box(0.1, 0.4, 0.1, SH.rail, bx, gy + 1.34, fz);
  // Capitanía del puerto.
  house(c, { x: 1.9, z: -56.4, y: QUAY, w: 3.4, d: 3.4, floors: 2, wall: '#F6E6CE', roof: 'hip', panes: 'arched', shutter: SH.turq, ground: 'door', balcony: 0, vines: false, lod: 0 });
  c.box(0.9, 0.9, 0.06, '#FFFFFF', 1.9, QUAY + 3.55, -56.36).box(0.07, 0.34, 0.04, SH.rail, 1.9, QUAY + 3.98, -56.32).box(0.3, 0.07, 0.04, SH.rail, 2.02, QUAY + 3.98, -56.32);
  c.box(0.08, 3.2, 0.08, '#F2F4F6', -0.2, QUAY, -53.6).box(0.9, 0.55, 0.05, SH.turq, 0.25, QUAY + 2.6, -53.6);
}

/** Iglesia en la terraza alta: fachada con rosetón y portal, campanario con reloj y cúpula turquesa. */
function church(c: Coast) {
  const y = 6.0;
  const x = 17.2;
  const z = -73.2;
  const w = 4.4;
  const d = 6.2;
  const h = 4.6;
  const cz = z - d / 2;
  const white = '#FBF3E4';
  c.box(w, h + 1.2, d, white, x, y - 1.2, cz).box(w + 0.06, 0.5, d + 0.06, SH.plinth, x, y, cz);
  for (const s of [-1, 1]) c.box(0.36, h, 0.14, SH.cornice, x + s * (w / 2 - 0.18), y, z + 0.05);
  c.box(w + 0.2, 0.18, d + 0.2, SH.cornice, x, y + h - 0.18, cz);
  const run = w / 2 + 0.25;
  const rise = (w / 2) * Math.tan(0.5);
  for (const s of [1, -1]) c.tilt(run / Math.cos(0.5), 0.18, d + 0.5, '#C9653D', x + (s * run) / 2, y + h + rise / 2 + 0.06, cz, 0, 0, -s * 0.5);
  c.box(w * 0.6, rise * 0.4, d, white, x, y + h, cz).box(w * 0.3, rise * 0.3, d, white, x, y + h + rise * 0.4, cz);
  // Portal en arco con escalones, rosetón que brilla de noche y ventanales del costado.
  c.box(1.1, 1.9, 0.06, '#6B4228', x, y, z).box(0.66, 0.32, 0.06, '#6B4228', x, y + 1.9, z).box(1.6, 0.18, 0.14, SH.cornice, x, y + 2.32, z + 0.05);
  c.box(2.6, 0.16, 0.9, SH.pave, x, y, z + 0.45).box(2.0, 0.16, 0.5, SH.pave, x, y + 0.16, z + 0.25);
  c.box(1.1, 1.1, 0.05, SH.frame, x, y + 2.75, z).glow(0.76, 0.76, 0.06, x, y + 2.92, z, '#8FF0F4');
  for (const dz of [-1.3, 1.3]) {
    c.box(0.05, 1.5, 0.6, SH.glass, x - w / 2 - 0.02, y + 1.6, cz + dz).box(0.05, 0.2, 0.34, SH.glass, x - w / 2 - 0.02, y + 3.1, cz + dz);
    c.box(0.3, 3.2, 0.36, SH.cornice, x - w / 2 - 0.12, y, cz + dz + 0.75);
  }
  // Cúpula sobre el crucero: tambor octogonal con ventanas, casquete en gradas y linterna.
  const dz = z - d + 1.5;
  octagon(c, x, y + h - 0.2, dz, 2.5, 2.0, white);
  for (const dx of [-0.55, 0, 0.55]) c.box(0.26, 0.7, 0.05, SH.glass, x + dx, y + h + 0.8, dz + 1.26);
  octagon(c, x, y + h + 1.8, dz, 2.7, 0.16, SH.cornice);
  [[2.3, 0.5, SH.turq], [1.75, 0.45, '#3BB8C6'], [1.1, 0.4, SH.turq]].forEach(([s, hh, col], i) => octagon(c, x, y + h + 1.96 + i * 0.47, dz, s as number, hh as number, col as string));
  c.box(0.46, 0.5, 0.46, SH.frame, x, y + h + 3.36, dz).box(0.56, 0.12, 0.56, SH.turq, x, y + h + 3.86, dz);
  c.box(0.08, 0.62, 0.08, '#E2B65C', x, y + h + 3.98, dz).box(0.36, 0.08, 0.08, '#E2B65C', x, y + h + 4.36, dz);
  // Campanario.
  const tx = 13.6;
  const tz = -73.6;
  c.box(2.0, 9.4, 2.0, '#F4E6CF', tx, y - 1.2, tz).box(2.12, 0.5, 2.12, SH.plinth, tx, y, tz);
  for (const ty of [2.0, 4.0]) c.box(0.24, 0.7, 0.05, SH.glass, tx, y + ty, tz + 1.01).box(0.05, 0.7, 0.24, SH.glass, tx + 1.01, y + ty, tz);
  c.box(0.9, 0.9, 0.05, '#FFFFFF', tx, y + 5.4, tz + 1.02).box(0.07, 0.34, 0.04, SH.rail, tx, y + 5.82, tz + 1.05).box(0.3, 0.07, 0.04, SH.rail, tx + 0.12, y + 5.82, tz + 1.05);
  c.box(2.2, 0.2, 2.2, SH.cornice, tx, y + 6.6, tz);
  for (const [px, pz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) c.box(0.42, 1.6, 0.42, '#F4E6CF', tx + px * 0.79, y + 6.8, tz + pz * 0.79);
  c.box(1.2, 1.6, 1.2, SH.shade, tx, y + 6.8, tz).box(0.6, 0.6, 0.6, '#E2B65C', tx, y + 7.5, tz + 0.2);
  c.box(2.3, 0.22, 2.3, SH.cornice, tx, y + 8.4, tz);
  octagon(c, tx, y + 8.62, tz, 1.7, 0.4, SH.turq);
  octagon(c, tx, y + 9.02, tz, 1.1, 0.38, '#3BB8C6');
  c.box(0.08, 0.7, 0.08, '#E2B65C', tx, y + 9.4, tz).box(0.34, 0.08, 0.08, '#E2B65C', tx, y + 9.82, tz);
  // Atrio con dos cipreses y faroles.
  for (const s of [-1, 1]) cypress(c, x + s * 2.9, -72.2, y, 2.4);
  for (const px of [15.6, 18.8]) c.box(0.09, 1.6, 0.09, SH.rail, px, y, -72.0).glow(0.22, 0.26, 0.22, px, y + 1.6, -72.0);
}

/** Mirador redondo en la loma del promontorio: columnas blancas, cúpula turquesa y su jardín. */
function rotunda(c: Coast) {
  const { x, y, z } = KNOLL;
  octagon(c, x, y, z, 3.8, 0.35, SH.cornice);
  octagon(c, x, y + 0.35, z, 3.1, 0.25, SH.pave);
  for (let i = 0; i < 8; i++) {
    const a = i * Q + Q / 2;
    c.box(0.24, 2.1, 0.24, '#FFFFFF', x + Math.cos(a) * 1.2, y + 0.6, z + Math.sin(a) * 1.2);
  }
  octagon(c, x, y + 2.7, z, 3.0, 0.36, '#FFFFFF');
  [[2.6, 0.5, SH.turq], [2.0, 0.45, '#3BB8C6'], [1.3, 0.4, SH.turq]].forEach(([s, hh, col], i) => octagon(c, x, y + 3.06 + i * 0.47, z, s as number, hh as number, col as string));
  c.glow(0.42, 0.46, 0.42, x, y + 4.47, z, '#FFE7A0').box(0.56, 0.12, 0.56, SH.turq, x, y + 4.93, z).box(0.08, 0.5, 0.08, '#E2B65C', x, y + 5.05, z);
  // Murito del jardín con dos cipreses, bancos y una palmera en la villa vecina.
  c.box(5.4, 0.45, 0.25, SH.cornice, x, y - 0.1, z + 2.6).box(0.25, 0.45, 2.6, SH.cornice, x - 2.7, y - 0.1, z + 1.3);
  cypress(c, x - 2.3, z - 1.6, y, 3.0);
  cypress(c, x + 2.4, z - 1.2, y, 2.6);
  const vy = groundAt(-17, -51.5) ?? 3;
  house(c, { x: -17, z: -50.2, y: vy, w: 3.6, d: 3.0, floors: 2, wall: '#FFFFFF', roof: 'hip', panes: 'shutter', shutter: SH.azul, ground: 'door', balcony: 1, vines: true, lod: 0 });
}

/** Lo alto de la loma: ermita con espadaña entre cipreses, un cortijo con olivar y la atalaya del cabo. */
function hilltop(c: Coast) {
  const ex = 14;
  const ez = -103;
  const ey = (groundAt(ex, ez) ?? 10) - 0.2;
  c.box(2.6, 2.6 + 1.2, 3.4, '#FFFFFF', ex, ey - 1.2, ez - 1.7);
  [1, 0.6].forEach((k, i) => c.box(2.9 * k, 0.32, 3.7 * k, i ? SH.roofs[1] : SH.roofs[0], ex, ey + 2.6 + i * 0.32, ez - 1.7));
  c.box(1.3, 1.2, 0.3, '#FFFFFF', ex, ey + 2.6, ez + 0.05).box(0.5, 0.6, 0.06, SH.shade, ex, ey + 2.9, ez + 0.2).box(0.3, 0.3, 0.1, '#E2B65C', ex, ey + 3.05, ez + 0.18);
  c.box(0.8, 1.4, 0.05, '#6B4228', ex, ey, ez + 0.01);
  for (let i = 0; i < 4; i++) cypress(c, ex - 3 + i * 0.9, ez + 2.2 + i * 1.4, groundAt(ex - 3 + i * 0.9, ez + 2.2 + i * 1.4) ?? ey, 2.8);
  const fx = 27;
  const fz = -98;
  const fy = (groundAt(fx, fz) ?? 10) - 0.2;
  c.box(5.2, 2.2 + 1.2, 2.8, '#FBF6EC', fx, fy - 1.2, fz - 1.4);
  [1, 0.62].forEach((k, i) => c.box(5.6 * k, 0.3, 3.2 * k, i ? SH.roofs[1] : SH.roofs[2], fx, fy + 2.2 + i * 0.3, fz - 1.4));
  for (const dx of [-1.6, 0, 1.6]) c.box(0.5, 0.7, 0.05, SH.glass, fx + dx, fy + 1.1, fz + 0.01);
  c.box(4.8, 0.7, 0.2, '#EFE4CD', fx - 1.0, fy - 0.3, fz + 2.4);
  for (const [ox, oz] of [[-3.6, 1.0], [-2.2, 3.0], [3.4, 1.4], [2.0, 3.4]] as const) olive(c, fx + ox, fz + oz, groundAt(fx + ox, fz + oz) ?? fy);
  // Atalaya sobre el acantilado de la derecha.
  const ay = groundAt(37, -55) ?? 0;
  octagon(c, 37, ay - 1, -55, 1.9, 5.6, '#D9C8A6');
  for (const [dx, dz] of [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]] as const) c.box(0.45, 0.45, 0.45, '#D9C8A6', 37 + dx, ay + 4.6, -55 + dz);
  c.box(0.24, 0.5, 0.05, SH.shade, 37, ay + 3, -54.02);
}

/** Veleros de costado (se ve la vela), cada vez más chicos hacia el estrecho, un barco en el horizonte y boyas. */
function bay(c: Coast) {
  for (const [x, z, s, sail] of [
    [-2.6, -33.5, 1, '#FFFFFF'], [0.8, -40.5, 0.9, '#FFFFFF'], [-4.4, -47.5, 0.8, SH.turq], [5.6, -48.8, 0.75, '#FFFFFF'],
    [-6.0, -63, 0.75, '#FFFFFF'], [-3.0, -78, 0.8, '#F08A3C'], [-9.5, -96, 0.9, '#FFFFFF'],
  ] as const) sailboat(c, x, z, s, sail);
  // Barco blanco lejos, en el horizonte del estrecho.
  c.box(4.4, 0.7, 1.2, '#FFFFFF', -9, SEA - 0.1, -150).box(4.4, 0.18, 1.22, SH.azul, -9, SEA + 0.12, -150);
  c.box(2.6, 0.7, 1.0, '#F4F6F8', -9.4, SEA + 0.6, -150).box(1.2, 0.5, 0.8, '#F4F6F8', -9.6, SEA + 1.3, -150).box(0.4, 0.6, 0.4, '#C9653D', -8.6, SEA + 1.3, -150);
  for (const [x, z, col] of [[-1.0, -37, '#E5484D'], [3.0, -45, '#FCD34D'], [-3.6, -55, '#E5484D']] as const) c.box(0.32, 0.4, 0.32, col, x, SEA - 0.1, z);
}

function sailboat(c: Coast, x: number, z: number, s: number, sail: string) {
  const L = 2.2 * s;
  c.box(L, 0.32 * s, 0.7 * s, SH.azul, x, SEA - 0.12, z).box(L, 0.18 * s, 0.72 * s, '#FFFFFF', x, SEA - 0.12 + 0.3 * s, z);
  c.box(0.4 * s, 0.36 * s, 0.46 * s, '#FFFFFF', x + L / 2 + 0.12 * s, SEA - 0.02, z).box(L * 0.7, 0.06, 0.5 * s, '#A0703F', x - 0.1, SEA + 0.36 * s, z);
  c.box(0.7 * s, 0.3 * s, 0.5 * s, '#FFFFFF', x - 0.35 * s, SEA + 0.4 * s, z);
  const mh = 2.6 * s;
  c.box(0.08, mh, 0.08, '#E8E8E8', x + 0.15 * s, SEA + 0.4 * s, z);
  // Vela mayor (popa, hacia -x) y foque (proa), en gradas que se angostan arriba.
  [1.15, 0.9, 0.62, 0.34].forEach((k, i) => c.box(k * s, mh * 0.21, 0.05, sail, x + 0.08 * s - (k * s) / 2, SEA + 0.6 * s + i * mh * 0.21, z));
  [0.66, 0.44, 0.22].forEach((k, i) => c.box(k * s, mh * 0.24, 0.05, '#FFFFFF', x + 0.22 * s + (k * s) / 2, SEA + 0.55 * s + i * mh * 0.24, z + 0.04));
}
