import { COLOR_FIELDS,type Swatch } from './avatar-catalog.js';

/* ---------- Colores ---------- */

const toRgb = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};
const toHex = (r: number, g: number, b: number) => {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((c(r) << 16) | (c(g) << 8) | c(b)).toString(16).padStart(6, '0').toUpperCase()}`;
};

/** Mezcla dos colores (t = 0 → a, t = 1 → b). */
export function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = toRgb(a);
  const [r2, g2, b2] = toRgb(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/** Oscurece (k < 1) o aclara (k > 1) un color. */
export function shadeHex(h: string, k: number): string {
  const [r, g, b] = toRgb(h);
  return toHex(r * k, g * k, b * k);
}

/** Color en la posición t (0..1) de un degradado. */
export function rampAt(stops: readonly string[], t: number): string {
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return mixHex(stops[i]!, stops[i + 1]!, x - i);
}

/** Qué tan claro es un color (0..1). */
export function lightness(h: string): number {
  const [r, g, b] = toRgb(h);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Nombre del tono si es uno de los sugeridos; si no, "Tono a tu medida". */
export function colorLabel(field: keyof typeof COLOR_FIELDS, value: string): string {
  const found = Object.values(COLOR_FIELDS[field].presets as Record<string, Swatch>).find((s) => s.hex === value);
  return found?.label ?? 'Tono a tu medida';
}

