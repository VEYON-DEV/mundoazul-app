import { ISLANDS, type IslandId } from '@mundoazul/shared';

/*
 * El ADN visual de MundoAzul (rediseño del 28 nov 2026). Cada sección tiene su color de fondo; las
 * tarjetas van blancas encima; una sola acción principal por pantalla, de 72 dp; texto ≥ 18 dp.
 * Fuente: Atkinson Hyperlegible Next (800 para títulos, 700 para etiquetas, 400 para texto).
 */

export const color = {
  tinta: '#0E1B3D',
  tinta2: '#4A5676',
  papel: '#FFFFFF',
  niebla: '#EEF2F8',
  linea: '#E3E7EF',
  marca: '#1D4ED8',
  marcaClara: '#DCEBFF',
  marcaHonda: '#0C1E4A',
  sol: '#FFC53D',
  solBorde: '#C98F12',
  premio: '#FFF4D1',
  ok: '#2E9E5B',
  okSuave: '#DDF7E7',
  okTexto: '#17703D',
  peligro: '#9F1D2B',
  peligroSuave: '#FDE7EA',
  vidrio: 'rgba(255,255,255,0.16)',
  vidrioBorde: 'rgba(255,255,255,0.32)',
} as const;

/** Fondos por sección (degradados de arriba hacia abajo) y el color de texto que va encima. */
export const tonos = {
  marca: { colores: ['#3F7BFF', '#1D4ED8', '#1638A8'], texto: '#FFFFFF' },
  sol: { colores: ['#FFD36B', '#F6B43A'], texto: color.tinta },
  ambar: { colores: ['#FFD27A', '#F7A93B'], texto: color.tinta },
  cielo: { colores: ['#8FD3FF', '#4A9BF2', '#2F6FE0'], texto: '#FFFFFF' },
  uva: { colores: ['#8C6CF0', '#6440D8', '#3F2A9E'], texto: '#FFFFFF' },
  noche: { colores: ['#1D4ED8', '#163A9E', '#0F2766'], texto: '#FFFFFF' },
  fiesta: { colores: ['#3DBE72', '#2E9E5B', '#1F7A44'], texto: '#FFFFFF' },
} as const satisfies Record<string, { colores: readonly [string, string, ...string[]]; texto: string }>;
export type Tono = keyof typeof tonos;

/** Color de cada isla (la fuente es `@mundoazul/shared`). */
export function colorIsla(id: IslandId): string {
  return ISLANDS.find((i) => i.id === id)?.color ?? color.marca;
}

/** Sobre Mi ciudad (amarillo) el texto va oscuro; sobre las demás islas, blanco. */
export function textoSobreIsla(id: IslandId): string {
  return id === 'ciudad' || id === 'conocimiento' ? color.tinta : '#FFFFFF';
}

/** Mezcla un color #RRGGBB con blanco (k = 0 nada, 1 blanco) o con negro si k < 0. */
export function mezcla(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const out = c.map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export const fuente = {
  titulo: 'AtkinsonHyperlegibleNext_800ExtraBold',
  fuerte: 'AtkinsonHyperlegibleNext_700Bold',
  texto: 'AtkinsonHyperlegibleNext_400Regular',
} as const;

export const letra = {
  enorme: { fontFamily: fuente.titulo, fontSize: 40, lineHeight: 42, letterSpacing: -0.6 },
  titulo: { fontFamily: fuente.titulo, fontSize: 34, lineHeight: 37, letterSpacing: -0.5 },
  subtitulo: { fontFamily: fuente.titulo, fontSize: 26, lineHeight: 30, letterSpacing: -0.2 },
  seccion: { fontFamily: fuente.titulo, fontSize: 21, lineHeight: 26 },
  etiqueta: { fontFamily: fuente.fuerte, fontSize: 20, lineHeight: 24 },
  texto: { fontFamily: fuente.texto, fontSize: 19, lineHeight: 26 },
  suave: { fontFamily: fuente.fuerte, fontSize: 17, lineHeight: 22 },
  boton: { fontFamily: fuente.titulo, fontSize: 22, lineHeight: 26 },
} as const;

/** Medidas táctiles y radios. */
export const medida = {
  toque: 64,
  principal: 72,
  margen: 16,
  hueco: 12,
  radioFila: 24,
  radioTarjeta: 28,
  radioPanel: 36,
  pildora: 999,
} as const;

/** Sombras suaves (Android usa elevation). */
export const sombra = {
  tarjeta: { shadowColor: '#0E1B3D', shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  suave: { shadowColor: '#0E1B3D', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  barra: { shadowColor: '#0E1B3D', shadowOpacity: 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: -8 }, elevation: 14 },
} as const;
