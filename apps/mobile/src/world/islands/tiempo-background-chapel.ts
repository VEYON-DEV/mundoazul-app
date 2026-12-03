import { H, type Hill } from './tiempo-background-kit';
import { T } from './tiempo-parts';

/*
 * La capilla del cerro: nave de cal con su fachada de remate escalonado,
 * portada en arco, rosetón y ventanas altas entre contrafuertes, y al lado el
 * campanario de piedra con su campana y el chapitel de tejas azules: eco
 * lejano de la torre del reloj.
 */

const WALL = '#F4E8D2';
const SHADE = '#E3D3B6';
const DARK = '#4A4E5E';

/** Capilla con la fachada hacia +z centrada en (x, z), apoyada en `y`: nave de `w` × `d`. */
export function chapel(hill: Hill, x: number, z: number, y: number, w = 2.0, d = 2.8) {
  const { b } = hill;
  const front = z + d / 2;
  const eave = y + 2.3;
  // Zócalo, nave y fachada que sobresale con su remate escalonado y la cruz.
  b.box(w + 0.16, 0.34, d + 0.12, H.plinth, x, y, z).box(w, 2.3, d, WALL, x, y, z);
  b.box(w + 0.24, 2.7, 0.24, WALL, x, y, front + 0.02);
  [w - 0.1, w * 0.64, w * 0.32].forEach((s, i) => b.box(s, 0.32, 0.24, i % 2 ? SHADE : WALL, x, y + 2.7 + i * 0.32, front + 0.02));
  b.box(w + 0.32, 0.1, 0.32, H.trim, x, y + 2.68, front + 0.02);
  b.box(0.1, 0.5, 0.08, T.gold, x, y + 3.66, front + 0.02).box(0.32, 0.08, 0.08, T.gold, x, y + 3.92, front + 0.02);
  // Portada: jamba, puerta de madera, arco escalonado y dos peldaños.
  b.box(0.98, 1.56, 0.08, H.frame, x, y + 0.22, front + 0.16);
  b.box(0.72, 0.18, 0.08, H.frame, x, y + 1.78, front + 0.16).box(0.42, 0.14, 0.08, H.frame, x, y + 1.96, front + 0.16);
  b.box(0.66, 1.34, 0.1, '#6B4228', x, y + 0.22, front + 0.19).box(0.4, 0.16, 0.1, '#6B4228', x, y + 1.56, front + 0.19);
  b.box(1.5, 0.12, 0.34, H.stone3, x, y, front + 0.3).box(1.2, 0.1, 0.24, H.lane, x, y + 0.12, front + 0.25);
  // Rosetón: marco en rombo y vidrio que se enciende.
  b.boxC(0.62, 0.62, 0.05, H.frame, x, y + 2.3, front + 0.15, 0, 0, Math.PI / 4);
  hill.lit(0.42, 0.42, 0.06, x, y + 2.09, front + 0.17);

  // Tejado a dos aguas a lo largo de la nave, en dos hileras por faldón, con cumbrera.
  const pitch = 0.62;
  const half = w / 2 + 0.26;
  const rise = (w / 2) * Math.tan(pitch);
  b.box(w * 0.6, rise * 0.4, d, WALL, x, eave, z).box(w * 0.3, rise * 0.3, d, WALL, x, eave + rise * 0.4, z);
  for (const s of [1, -1]) {
    for (const k of [0.25, 0.75]) {
      const len = half / Math.cos(pitch) / 2;
      b.boxC(len + 0.02, 0.14, d + 0.2, k < 0.5 ? T.terracotta : T.terracotta2, x + s * half * k, eave + rise - half * k * Math.tan(pitch) + 0.08, z - 0.12, 0, 0, -s * pitch);
    }
  }
  b.box(0.22, 0.12, d + 0.24, '#A9542F', x, eave + rise + 0.02, z - 0.12);

  // Costado que ve la cámara: contrafuertes y dos ventanas altas en arco.
  const side = x + w / 2;
  for (const dz of [-0.95, 0.1, 1.15]) {
    b.box(0.3, 1.7, 0.36, H.stone2, side + 0.14, y, z + dz).box(0.24, 0.5, 0.3, H.stone, side + 0.1, y + 1.7, z + dz);
  }
  for (const dz of [-0.42, 0.62]) {
    b.box(0.05, 0.86, 0.32, H.glass, side + 0.02, y + 0.9, z + dz).box(0.05, 0.12, 0.18, H.glass, side + 0.02, y + 1.76, z + dz);
    b.box(0.12, 0.08, 0.46, H.trim, side + 0.05, y + 0.84, z + dz);
  }
}

/** Campanario de piedra (base de `s` × `s`) junto a la capilla: fuste con fajas, campanas en arcos y chapitel azul. */
export function belfry(hill: Hill, x: number, z: number, y: number, s = 1.25) {
  const { b } = hill;
  const shaft = 3.4;
  b.box(s + 0.16, 0.4, s + 0.16, H.plinth, x, y, z).box(s, shaft, s, WALL, x, y, z);
  for (const fy of [1.25, 2.5]) b.box(s + 0.08, 0.08, s + 0.08, SHADE, x, y + fy, z);
  // Esquinas de sillar en la arista que ve la cámara.
  for (let i = 0, fy = y + 0.4; fy < y + shaft - 0.3; i++, fy += 0.42) {
    b.box(i % 2 ? 0.22 : 0.36, 0.36, 0.05, H.stone3, x + s / 2 - (i % 2 ? 0.09 : 0.16), fy, z + s / 2 + 0.02);
  }
  // Saeteras: una por piso en el frente y en el costado.
  for (const fy of [0.6, 1.75]) b.box(0.14, 0.42, 0.04, DARK, x, y + fy, z + s / 2 + 0.01).box(0.04, 0.42, 0.14, DARK, x + s / 2 + 0.01, y + fy + 0.3, z);
  // Reloj chico, como el de la torre grande.
  b.box(0.5, 0.5, 0.05, H.frame, x, y + 2.7, z + s / 2 + 0.02).box(0.36, 0.36, 0.05, '#FFF8E6', x, y + 2.77, z + s / 2 + 0.04);
  b.box(0.04, 0.16, 0.03, '#2B3A55', x, y + 2.95, z + s / 2 + 0.07).box(0.12, 0.04, 0.03, '#2B3A55', x + 0.06, y + 2.93, z + s / 2 + 0.07);
  // Cornisa, campanario abierto en arcos con la campana dorada.
  const bel = y + shaft;
  b.box(s + 0.22, 0.12, s + 0.22, H.trim, x, bel, z);
  b.box(s - 0.34, 0.95, s - 0.34, DARK, x, bel + 0.12, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.3, 1.0, 0.3, WALL, x + sx * (s / 2 - 0.15), bel + 0.12, z + sz * (s / 2 - 0.15));
  for (const [dx, dz, ww, dd] of [[0, s / 2 - 0.12, s, 0.24], [s / 2 - 0.12, 0, 0.24, s]] as const) b.box(ww, 0.2, dd, WALL, x + dx, bel + 0.92, z + dz);
  b.box(0.36, 0.34, 0.36, T.gold, x, bel + 0.42, z).box(0.24, 0.12, 0.24, T.gold, x, bel + 0.76, z);
  // Chapitel de tejas azules escalonado, con la cruz.
  const cap = bel + 1.12;
  b.box(s + 0.3, 0.14, s + 0.3, H.trim, x, cap, z);
  [s + 0.12, s * 0.74, s * 0.46, s * 0.2].forEach((c, i) => b.box(c, 0.3, c, i % 2 ? T.tile2 : T.tile, x, cap + 0.14 + i * 0.3, z));
  b.box(0.08, 0.5, 0.08, T.gold, x, cap + 1.34, z).box(0.3, 0.07, 0.07, T.gold, x, cap + 1.6, z);
}
