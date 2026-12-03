import type { Fondo } from './vinculos-background';
import { IRON, STONE, WOOD } from './vinculos-background-casas';
import { cypress } from './vinculos-background-monte';

/*
 * Los lugares que ordenan el barrio de la otra orilla: el puente de arcos que
 * sale del mirador, la puerta del barrio donde aterriza, la plazuela con su
 * fuente, su árbol y banderines, y la capilla blanca con espadaña (otra
 * silueta que el campanario de la plaza: frontón escalonado y dos campanas).
 */

const BRIDGE = '#CDAF86';
const WATER = '#58C3EE';
const FLAGS = ['#E5484D', '#F2B233', '#3B6FD8', '#2E9E5B', '#EE5B9F'] as const;

/** Escalinata que sube hacia el fondo (−v) desde `y0` hasta `y1`, empezando en `v`. */
export function steps(f: Fondo, u: number, v: number, y0: number, y1: number, width: number, run = 0.36) {
  const n = Math.max(2, Math.round((y1 - y0) / 0.24));
  const rise = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    f.box(width, (i + 1) * rise, run, i % 2 ? '#DCC29A' : '#E6CFA8', u, y0, v + (n - i - 0.5) * run);
  }
  // Pretiles a los lados de la escalinata.
  for (const s of [-1, 1]) f.box(0.14, y1 - y0 + 0.3, n * run, '#C9AA80', u + s * (width / 2 + 0.07), y0, v + (n * run) / 2);
}

/** Farol de calle: poste de fierro y farolito que se enciende. */
export function streetLamp(f: Fondo, u: number, v: number, y: number) {
  const part = f.local(u, v, 0);
  part(0.08, 1.3, 0.08, IRON, 0, y, 0);
  part(0.3, 0.06, 0.06, IRON, 0.12, y + 1.28, 0);
  f.pane(part, 0.18, 0.24, 0.18, 0.24, y + 1.02, 0, '#E9D9B5');
}

/** Puente de arcos del mirador a la otra orilla, con faroles, y la puerta del barrio donde llega. */
export function bridge(f: Fondo) {
  f.box(1.6, 0.36, 12.2, BRIDGE, 0, 2.94, -21.0);
  for (const s of [-1, 1]) f.box(0.16, 0.42, 12.2, STONE, s * 0.78, 3.3, -21.0);
  for (const v of [-18.6, -22.8]) {
    f.box(1.9, 5.6, 1.1, BRIDGE, 0, -3.2, v).box(1.7, 0.6, 2.4, '#D9BE96', 0, 2.36, v);
    f.box(1.0, 5.0, 1.0, '#BFA07A', 0, -3.2, v + 0.4, Math.PI / 4);
  }
  for (const v of [-17.4, -24.2]) streetLamp(f, 0.78, v, 3.72);
  // Puerta del barrio: dos pilares, dintel y remate, con una buganvilla encima.
  const v = -27.4;
  for (const s of [-1, 1]) f.box(0.5, 2.3, 0.56, STONE, s * 1.05, 3.3, v);
  f.box(2.7, 0.4, 0.64, '#E2C79C', 0, 5.6, v).box(1.5, 0.3, 0.5, STONE, 0, 6.0, v).box(0.5, 0.3, 0.4, STONE, 0, 6.3, v);
  f.box(1.2, 0.5, 0.5, '#3E9A47', -0.7, 6.0, v + 0.1).box(0.7, 0.4, 0.4, '#D6287A', -1.0, 6.2, v + 0.25).box(0.5, 0.36, 0.36, '#EE5B9F', -0.3, 6.3, v + 0.2);
  f.box(0.4, 0.9, 0.3, '#3E9A47', -1.3, 4.6, v + 0.3).box(0.32, 0.3, 0.3, '#D6287A', -1.3, 5.2, v + 0.4);
}

/** Plazuela del barrio: fuente, árbol de sombra, bancas, faroles, banderines y vecinos. */
export function plazuela(f: Fondo, y: number) {
  // Rosetón de piedra bajo la fuente.
  for (const t of [0, Math.PI / 4]) f.box(3.0, 0.05, 3.0, '#EBD5AE', -2.0, y, -33.0, t);
  for (const t of [0, Math.PI / 4]) {
    f.box(1.8, 0.45, 1.8, STONE, -2.0, y, -33.0, t);
    f.box(1.5, 0.06, 1.5, WATER, -2.0, y + 0.42, -33.0, t);
  }
  f.box(0.3, 1.0, 0.3, STONE, -2.0, y + 0.4, -33.0).box(0.8, 0.12, 0.8, STONE, -2.0, y + 1.3, -33.0).box(0.5, 0.05, 0.5, WATER, -2.0, y + 1.42, -33.0);
  // Árbol de sombra con su banca redonda.
  const tu = -4.5;
  const tv = -32.0;
  f.box(1.4, 0.4, 1.4, STONE, tu, y, tv).box(0.42, 1.9, 0.42, '#6A4A30', tu, y + 0.4, tv);
  f.box(2.6, 1.0, 2.3, '#3F8A41', tu + 0.1, y + 2.1, tv).box(1.9, 0.8, 1.7, '#55A048', tu - 0.2, y + 2.9, tv + 0.1).box(1.0, 0.5, 1.0, '#6CB653', tu + 0.3, y + 3.6, tv - 0.2);
  for (const [u, v] of [[0.6, -31.4], [-3.4, -35.2]] as const) {
    f.box(1.2, 0.24, 0.42, WOOD, u, y + 0.2, v).box(1.2, 0.4, 0.08, WOOD, u, y + 0.44, v - 0.18);
  }
  streetLamp(f, 1.6, -33.6, y);
  streetLamp(f, -5.2, -35.6, y);
  // Banderines del árbol a los soportales.
  const a = [tu + 0.8, y + 2.4, tv - 0.6] as const;
  const b = [0.8, y + 2.7, -34.6] as const;
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const sag = Math.sin(Math.PI * t) * 0.4;
    f.box(0.2, 0.22, 0.04, FLAGS[i % FLAGS.length]!, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag - 0.22, a[2] + (b[2] - a[2]) * t, 0.5);
  }
  for (const [u, v, c] of [[-0.6, -31.2, '#D6287A'], [2.0, -31.0, '#FFFFFF'], [-5.0, -30.9, '#F58CC0']] as const) {
    f.box(0.42, 0.36, 0.42, '#C8643B', u, y, v).box(0.4, 0.3, 0.4, '#4E9A45', u, y + 0.36, v).box(0.2, 0.14, 0.2, c, u + 0.06, y + 0.62, v + 0.06);
  }
  // Vecinos lejanos: figuritas quietas en la malla del fondo (la isla dormida no arma este fondo).
  for (const [u, v, shirt] of [[-0.9, -32.3, '#3B6FD8'], [-0.4, -32.5, '#E5484D'], [-3.6, -33.6, '#F2B233'], [0.9, -34.0, '#2E9E5B']] as const) {
    f.box(0.34, 0.5, 0.24, '#3A3F55', u, y, v).box(0.4, 0.42, 0.28, shirt, u, y + 0.5, v).box(0.24, 0.24, 0.24, '#C68A5E', u, y + 0.92, v);
  }
}

/** Capilla blanca de frente a la cámara: frontón escalonado, espadaña con dos campanas, rosetón y sacristía. */
export function chapel(f: Fondo, u: number, v: number, y: number) {
  const front = v + 2.2;
  const white = '#F7F1E8';
  f.box(3.2, 0.3, 4.8, STONE, u, y, v);
  f.box(2.8, 3.0, 4.4, white, u, y + 0.3, v);
  [3.3, 2.6, 1.9, 1.2, 0.5].forEach((w, i) => f.box(w, 0.24, 4.6, i % 2 ? '#DD8150' : '#C8643B', u, y + 3.3 + i * 0.24, v - 0.15));
  // Fachada que sobresale del tejado, en escalones, y la espadaña encima.
  f.box(3.0, 3.9, 0.3, white, u, y + 0.3, front).box(2.2, 0.6, 0.3, white, u, y + 4.2, front).box(1.5, 1.7, 0.3, white, u, y + 4.8, front);
  for (const s of [-1, 1]) {
    f.box(0.38, 0.62, 0.32, '#5A4636', u + s * 0.36, y + 5.3, front + 0.01);
    f.box(0.26, 0.3, 0.2, '#E2B13C', u + s * 0.36, y + 5.5, front);
  }
  f.box(0.9, 0.18, 0.36, STONE, u, y + 6.5, front).box(0.08, 0.5, 0.08, '#8A6A3A', u, y + 6.68, front).box(0.3, 0.08, 0.08, '#8A6A3A', u, y + 6.98, front);
  f.box(3.2, 0.12, 0.4, STONE, u, y + 4.16, front);
  // Puerta en arco, rosetón y escalones.
  const part = f.local(u, front, 0);
  part(1.1, 1.75, 0.08, STONE, 0, y + 0.3, 0.16);
  part(0.76, 1.4, 0.1, WOOD, 0, y + 0.3, 0.18);
  part(0.46, 0.16, 0.1, WOOD, 0, y + 1.7, 0.18);
  part(0.78, 0.78, 0.08, STONE, 0, y + 2.45, 0.16);
  f.pane(part, 0.48, 0.48, 0.1, 0, y + 2.6, 0.18, '#7A5FA8');
  for (let i = 0; i < 3; i++) f.box(2.0 - i * 0.3, 0.12, 0.4, STONE, u, y + 0.3 - (i + 1) * 0.12, front + 0.35 + i * 0.35);
  // Contrafuertes al costado del sol y la sacristía detrás.
  for (const dv of [0.8, -1.0]) f.box(0.36, 2.2, 0.5, '#EDE3D2', u + 1.55, y + 0.3, v + dv);
  f.box(1.4, 1.7, 1.6, white, u + 1.9, y + 0.3, v - 1.4).box(1.7, 0.2, 1.9, '#C8643B', u + 1.9, y + 2.0, v - 1.4).box(1.0, 0.2, 1.3, '#DD8150', u + 1.9, y + 2.2, v - 1.4);
  for (const s of [-1, 1]) cypress(f, u + s * 2.1, front - 0.4, y, 3.2);
}
