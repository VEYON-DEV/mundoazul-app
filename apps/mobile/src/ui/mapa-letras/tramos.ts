import { DESDE_TROZO } from './trozos';

/*
 * Los cuatro paisajes del mapa (diez niveles cada uno) y el castillo del final: nombre, colores de
 * sus fichas y dónde va su cartel (en fracciones del ancho del mapa, como en `trozos.ts`).
 */

export interface Tramo {
  nombre: string;
  sub: string;
  /** Color, su sombra, su canto y su brillo. */
  c: string;
  cd: string;
  cdd: string;
  cl: string;
  /** Altura del centro del cartel. */
  y: number;
}

const px = (dp: number) => dp / 360;

export const TRAMOS: readonly Tramo[] = [
  { nombre: 'El desierto de las letras', sub: 'Aprende, escribe y lee', c: '#F29A2E', cd: '#C96F12', cdd: '#8F4C08', cl: '#FFD08A', y: DESDE_TROZO.inicio + px(34) },
  { nombre: 'El volcán de las palabras', sub: 'Muy pronto', c: '#EC5434', cd: '#B12E16', cdd: '#7A1C0B', cl: '#FFA184', y: DESDE_TROZO.desierto + px(2) },
  { nombre: 'El glaciar de las sílabas', sub: 'Muy pronto', c: '#2E9BD8', cd: '#1A6C9E', cdd: '#0F4A6E', cl: '#A8E0FA', y: DESDE_TROZO.volcan + px(4) },
  { nombre: 'Las islas del cielo', sub: 'Muy pronto', c: '#8B5CF6', cd: '#5E36C2', cdd: '#3E2186', cl: '#D3C0FF', y: DESDE_TROZO.glaciar - px(6) },
];

export const CASTILLO: Tramo = { nombre: 'El castillo de las letras', sub: 'Aquí llegan los niveles nuevos', c: '#E8B04A', cd: '#B7801E', cdd: '#7C5510', cl: '#FFE3A3', y: DESDE_TROZO.cima - px(34) };

/** El paisaje del nivel (índice 0..39). */
export const tramoDe = (indice: number): Tramo => TRAMOS[Math.min(TRAMOS.length - 1, Math.floor(indice / 10))]!;
