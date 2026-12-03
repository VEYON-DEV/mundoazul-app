import type { ReactNode } from 'react';
import { G, Path } from 'react-native-svg';
import { colors } from '../theme';

/*
 * Lo común de la familia de íconos de MundoAzul, dibujada a mano en SVG sobre
 * la hoja aprobada (output/imagegen/mundoazul-icons-2026-10-28): siluetas
 * llenas y redondas, azul rey y dorado, y la sombra del planeta del logo (la
 * misma forma, corrida abajo a la derecha). Todo en una cuadrícula de 64.
 */

/** Los papeles de color de un dibujo. */
export interface Palette {
  /** Cuerpo principal. */
  body: string;
  /** Sombra del cuerpo. */
  shade: string;
  accent: string;
  accentShade: string;
  /** Detalles dentro de un cuerpo (ventanas, caras, letras). */
  detail: string;
  /** Formas secundarias. */
  soft: string;
  /** Huecos pequeños (puertas, pupilas, signos). */
  cut: string;
  /** Dibujo invertido: el cuerpo es claro (va sobre un fondo de color) y los detalles, azules. */
  inverted: boolean;
}

export type Glyph = (p: Palette) => ReactNode;

const GOLD = '#FFC53D';
const GOLD_SHADE = '#E3A21A';
const BRAND: Palette = { body: '#2F6BF0', shade: '#2456D3', accent: GOLD, accentShade: GOLD_SHADE, detail: '#FFFFFF', soft: '#8DBBFF', cut: '#0C1E4A', inverted: false };

/** Los azules de tinta de la app (y el de la marca) que piden los colores de la marca. */
const BRAND_INKS = new Set([colors.ink, colors.azul, colors.azulHondo, BRAND.body].map((c) => c.toLowerCase()));

/**
 * La paleta para el color que pide quien usa el ícono: los azules de la app dan
 * la marca; un color claro (blanco sobre un botón azul, algo elegido) invierte
 * el dibujo a blanco y dorado; otro color (error, apagado, una isla) lo tiñe de
 * ese tono y conserva el dorado. Solo lee hex (#rgb o #rrggbb), que es lo que
 * pasan todas las llamadas; otro formato (rgb(), un nombre) da la marca.
 */
export function paletteFor(color: string): Palette {
  const rgb = parseHex(color);
  if (!rgb || BRAND_INKS.has(color.toLowerCase())) return BRAND;
  if (luminance(rgb) > 0.6) {
    return { body: color, shade: rgba(rgb, 0.45), accent: GOLD, accentShade: GOLD_SHADE, detail: BRAND.body, soft: BRAND.soft, cut: BRAND.shade, inverted: true };
  }
  return { body: color, shade: mix(rgb, 0, 0.25), accent: GOLD, accentShade: GOLD_SHADE, detail: '#FFFFFF', soft: mix(rgb, 255, 0.55), cut: mix(rgb, 0, 0.5), inverted: false };
}

type Rgb = [number, number, number];

function parseHex(color: string): Rgb | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

function luminance(rgb: Rgb) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const rgba = ([r, g, b]: Rgb, a: number) => `rgba(${r},${g},${b},${a})`;
const mix = (rgb: Rgb, to: number, t: number) => `rgb(${rgb.map((v) => Math.round(v + (to - v) * t)).join(',')})`;

/* ---------- Formas (trazos `d` en la cuadrícula de 64) ---------- */

export const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;

export const rect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

/** Destello de cuatro puntas, como las estrellas del logo. */
export const sparkle = (cx: number, cy: number, r: number) => {
  const k = r * 0.2;
  return `M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`;
};

/** Estrella de cinco puntas. */
export const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2, d = i % 2 ? r * 0.48 : r;
    return `${i ? 'L' : 'M'}${(cx + d * Math.cos(a)).toFixed(2)} ${(cy + d * Math.sin(a)).toFixed(2)}`;
  }).join('') + 'Z';

/** Props de un trazo grueso y redondo (para bandas, asas y gestos). */
export const line = (color: string, width: number) =>
  ({ fill: 'none', stroke: color, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;

/** Relleno con esquinas redondeadas por un borde del mismo color. */
export const round = (color: string, width = 3) => ({ fill: color, stroke: color, strokeWidth: width, strokeLinejoin: 'round' }) as const;

/* ---------- La sombra de la marca ---------- */

const OFFSET = 2.5;

/** Dibuja `children` dos veces: en `shade`, corrido abajo a la derecha, y encima en `fill`. */
export function Shaded({ fill, shade, children }: { fill: string; shade: string; children: (color: string) => ReactNode }) {
  return (
    <>
      <G transform={`translate(${OFFSET} ${OFFSET})`}>{children(shade)}</G>
      {children(fill)}
    </>
  );
}

/** Uno o varios trazos llenos con su sombra; `join` redondea sus esquinas. */
export function Solid({ d, fill, shade, join }: { d: string | readonly string[]; fill: string; shade: string; join?: number }) {
  const paths = typeof d === 'string' ? [d] : d;
  return (
    <Shaded fill={fill} shade={shade}>
      {(c) => paths.map((x, i) => <Path key={i} d={x} {...(join ? round(c, join) : { fill: c })} />)}
    </Shaded>
  );
}
