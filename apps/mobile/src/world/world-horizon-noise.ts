/*
 * Formas del horizonte (world-horizon.ts): ruido por coordenadas, sin tiradas
 * de ningún generador del mundo. El mismo horizonte sale igual en cada celular.
 */

export function hash(i: number, j: number, s: number): number {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruido suave de 0 a 1. */
export function noise(x: number, y: number, s: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j, s);
  const b = hash(i + 1, j, s);
  const c = hash(i, j + 1, s);
  const d = hash(i + 1, j + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Ruido en tres escalas (formas grandes con borde quebrado), de 0 a 1. */
export function fbm(x: number, y: number, s: number): number {
  return (noise(x, y, s) * 4 + noise(x * 2.03, y * 2.03, s + 1) * 2 + noise(x * 4.1, y * 4.1, s + 2)) / 7;
}

/** Tabla de una forma que solo depende de u (costa, línea de nieve): se calcula una vez. */
export function lookup(u0: number, u1: number, fn: (u: number) => number): (u: number) => number {
  const n = Math.ceil((u1 - u0) * 2) + 1;
  const table = new Float32Array(n);
  for (let k = 0; k < n; k++) table[k] = fn(u0 + k / 2);
  return (u) => table[Math.min(n - 1, Math.max(0, Math.round((u - u0) * 2)))]!;
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
