import { shade } from '../blocks';
import { choose, H, type Hill, rnd } from './tiempo-background-kit';
import { T } from './tiempo-parts';

/*
 * El suelo del cerro: terrazas con muros de contención de piedra en hiladas
 * (con grosor, albardilla y contrafuertes), escalinatas con pretiles entre los
 * niveles, callejones de lajas y huertos de lavanda y verduras.
 */

/** Borde de atrás de la isla: hasta ahí llegan las terrazas. */
export const BACK = -15;

/** Contorno de una terraza visto desde la plaza: escalones de (x, z) que bajan hacia el frente (+z) y la derecha (+x). */
export type Edge = readonly (readonly [number, number])[];

/**
 * Una terraza de `y0` a `y`: por cada tramo a lo largo de x, un bloque de tierra
 * hasta el fondo con pasto encima; cada tramo del contorno lleva su muro.
 */
export function terrace(hill: Hill, y0: number, y: number, edge: Edge, grass: string) {
  for (let i = 1; i < edge.length; i++) {
    const [xa, za] = edge[i - 1]!;
    const [xb, zb] = edge[i]!;
    if (za === zb) {
      const cx = (xa + xb) / 2;
      const cz = (za + BACK) / 2;
      hill.b.box(xb - xa, y - y0 - 0.1, za - BACK, H.earth, cx, y0, cz).box(xb - xa, 0.1, za - BACK, grass, cx, y - 0.1, cz);
      retaining(hill, 'z', xa, xb, za, y0, y);
    } else retaining(hill, 'x', zb, za, xa, y0, y);
  }
}

/**
 * Muro de contención: cuerpo de piedra con grosor, albardilla clara que asoma
 * sobre el pasto, hiladas de sillares salientes de largo variado (los huecos
 * dejan ver la junta) y, si es alto, contrafuertes y alguna enredadera.
 * `axis` 'z': el muro mira a +z y corre por x de a0 a a1 en z = at; 'x': mira a +x y corre por z.
 */
export function retaining(hill: Hill, axis: 'x' | 'z', a0: number, a1: number, at: number, y0: number, y1: number) {
  const len = a1 - a0;
  const h = y1 - y0;
  const put = (along: number, out: number, w: number, hh: number, depth: number, color: string, y: number) => {
    if (axis === 'z') hill.b.box(w, hh, depth, color, along, y, at + out);
    else hill.b.box(depth, hh, w, color, at + out, y, along);
  };
  const mid = (a0 + a1) / 2;
  put(mid, -0.1, len, h - 0.06, 0.36, H.mortar, y0);
  put(mid, -0.1, len + 0.12, 0.14, 0.5, H.coping, y1 - 0.1);
  // Hiladas: sillares de 0,45 a 1 m, cada fila con su propio corte.
  for (let y = y0 + 0.03; y < y1 - 0.28; ) {
    const ch = Math.min(rnd(hill, 0.28, 0.4), y1 - 0.14 - y);
    for (let a = a0 + rnd(hill, 0, 0.3); a < a1 - 0.3; ) {
      const sw = Math.min(rnd(hill, 0.45, 1.0), a1 - a);
      if (hill.rand() < 0.68) put(a + sw / 2, 0.1, sw - 0.07, ch - 0.06, 0.1, choose(hill, [H.stone, H.stone2, H.stone3, H.stone]), y);
      a += sw;
    }
    y += ch;
  }
  if (h > 0.9 && len > 2.6) {
    for (let a = a0 + 1.4 + rnd(hill, 0, 0.6); a < a1 - 1.0; a += rnd(hill, 2.8, 3.8)) {
      put(a, 0.26, 0.42, h * 0.55, 0.36, H.stone2, y0);
      put(a, 0.18, 0.36, h * 0.85, 0.22, H.stone, y0);
      put(a, 0.18, 0.44, 0.1, 0.3, H.coping, y0 + h * 0.85);
    }
  }
  // Buganvillas y hiedra que cuelgan de la albardilla.
  for (let a = a0 + rnd(hill, 0.4, 1.6); a < a1 - 0.6; a += rnd(hill, 2.4, 4.6)) {
    const w = rnd(hill, 0.5, 1.1);
    const hang = Math.min(h - 0.15, rnd(hill, 0.3, 0.7));
    const c = hill.rand() < 0.55 ? choose(hill, H.bougain) : T.leaf;
    if (axis === 'z') hill.fol.box(w, hang, 0.16, c, a, y1 - hang - 0.02, at + 0.16);
    else hill.fol.box(0.16, hang, w, c, at + 0.16, y1 - hang - 0.02, a);
  }
}

/**
 * Escalinata que baja hacia +z (o +x) desde el borde de una terraza en (x, z):
 * peldaños de laja con su contrahuella y pretiles escalonados a los lados.
 */
export function stair(hill: Hill, x: number, z: number, y0: number, y1: number, axis: 'x' | 'z' = 'z', width = 0.9) {
  const n = Math.max(2, Math.round((y1 - y0) / 0.2));
  const run = 0.3;
  const put = (u: number, v: number, w: number, hh: number, d: number, color: string, y: number) => {
    if (axis === 'z') hill.b.box(w, hh, d, color, x + u, y, z + v);
    else hill.b.box(d, hh, w, color, x + v, y, z - u);
  };
  for (let i = 0; i < n; i++) {
    const top = y0 + (y1 - y0) * ((i + 1) / n);
    put(0, run * (n - 1 - i) + run / 2, width, top - y0, run, i % 2 ? H.lane2 : H.lane, y0);
  }
  // Pretiles: más altos arriba, bajan con los peldaños.
  const total = run * n;
  for (const s of [-1, 1]) {
    const u = s * (width / 2 + 0.1);
    put(u, total * 0.25, 0.2, y1 - y0 + 0.3, total * 0.5, H.stone2, y0);
    put(u, total * 0.75, 0.2, (y1 - y0) * 0.5 + 0.3, total * 0.5, H.stone, y0);
    put(u, total * 0.25, 0.26, 0.08, total * 0.5, H.coping, y1 + 0.3);
  }
}

/** Callejón de lajas a lo largo de x (o de z) a la altura `y`. */
export function lane(hill: Hill, axis: 'x' | 'z', a0: number, a1: number, at: number, y: number, w = 0.8) {
  const n = Math.max(1, Math.round((a1 - a0) / 1.1));
  const step = (a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const a = a0 + step * (i + 0.5);
    const c = i % 2 ? H.lane : H.lane2;
    if (axis === 'x') hill.b.box(step - 0.06, 0.03, w, c, a, y, at);
    else hill.b.box(w, 0.03, step - 0.06, c, at, y, a);
  }
}

/** Huerto en terraza: bordillo de piedra y surcos de lavanda o de verduras (`rows` a lo largo de x). */
export function plot(hill: Hill, x: number, z: number, y: number, w: number, d: number, kind: 'lavanda' | 'huerta') {
  hill.b.box(w + 0.16, 0.16, d + 0.16, H.stone2, x, y, z).box(w, 0.06, d, H.soil, x, y + 0.12, z);
  const rows = Math.max(2, Math.round(d / 0.55));
  for (let i = 0; i < rows; i++) {
    const rz = z - d / 2 + (i + 0.5) * (d / rows);
    if (kind === 'lavanda') {
      hill.fol.box(w - 0.2, 0.22, 0.3, '#6E9E5A', x, y + 0.16, rz).box(w - 0.3, 0.16, 0.24, i % 2 ? T.lavender : T.violet, x, y + 0.38, rz);
    } else {
      hill.fol.box(w - 0.24, 0.2, 0.22, i % 3 === 2 ? '#7CB342' : '#5DBB4C', x, y + 0.16, rz);
    }
  }
}

/** Pérgola con parra sobre un banco: cuatro pilares, vigas y la parra encima. */
export function pergola(hill: Hill, x: number, z: number, y: number, w: number, d: number) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) hill.b.box(0.16, 1.7, 0.16, H.stone3, x + sx * (w / 2 - 0.1), y, z + sz * (d / 2 - 0.1));
  for (const sz of [-1, 1]) hill.b.box(w + 0.2, 0.12, 0.14, H.wood, x, y + 1.7, z + sz * (d / 2 - 0.1));
  hill.fol.box(w + 0.1, 0.18, d - 0.1, T.leaf2, x, y + 1.82, z).box(w * 0.6, 0.26, 0.2, T.leaf, x - w * 0.15, y + 1.56, z + d / 2 - 0.06);
  hill.b.box(w * 0.6, 0.34, 0.36, H.wood, x, y, z - d / 4).box(w * 0.6, 0.06, 0.4, shade(H.wood, 1.15), x, y + 0.34, z - d / 4);
}
