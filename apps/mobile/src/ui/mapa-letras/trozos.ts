/*
 * Geometría del mapa del Reino de las Letras. GENERADO por scripts/mapa-letras/render.mjs:
 * no se edita a mano. Todo va en fracciones del ancho del mapa (1 = ancho de la pantalla), así
 * encaja igual en cualquier teléfono. Los trozos se apilan de arriba (el castillo) hacia abajo (el inicio).
 */

export const CIELO_MAPA = '#BFE1FA';

export const TROZOS_MAPA = [
  { nombre: 'cima', alto: 0.8194, fuente: require('../../../assets/mapa-letras/cima.webp') as number },
  { nombre: 'cielo', alto: 1.9898, fuente: require('../../../assets/mapa-letras/cielo.webp') as number },
  { nombre: 'glaciar', alto: 1.9898, fuente: require('../../../assets/mapa-letras/glaciar.webp') as number },
  { nombre: 'volcan', alto: 1.9898, fuente: require('../../../assets/mapa-letras/volcan.webp') as number },
  { nombre: 'desierto', alto: 1.9898, fuente: require('../../../assets/mapa-letras/desierto.webp') as number },
  { nombre: 'inicio', alto: 0.7019, fuente: require('../../../assets/mapa-letras/inicio.webp') as number },
] as const;

export const ALTO_MAPA = 9.4806;

/** Dónde está cada trozo (borde de arriba), en fracciones del ancho. */
export const DESDE_TROZO = {
  cima: 0.0000,
  cielo: 0.8194,
  glaciar: 2.8093,
  volcan: 4.7991,
  desierto: 6.7889,
  inicio: 8.7787,
} as const;

/** Centro de la ficha de cada nivel, del 1 al 40, en fracciones del ancho. */
export const PUNTOS_NIVEL: readonly (readonly [number, number])[] = [
  [0.7056, 8.6120], [0.7315, 8.4093], [0.6537, 8.2167], [0.5241, 8.0407],
  [0.3870, 7.8685], [0.2861, 7.6843], [0.2731, 7.4796], [0.3611, 7.2889],
  [0.4954, 7.1130], [0.6287, 6.9407], [0.7324, 6.6102], [0.6574, 6.4139],
  [0.5315, 6.2417], [0.3963, 6.0713], [0.2898, 5.8870], [0.2704, 5.6852],
  [0.3509, 5.4954], [0.4824, 5.3194], [0.6167, 5.1500], [0.7157, 4.9657],
  [0.6685, 4.6231], [0.5435, 4.4472], [0.4074, 4.2778], [0.2963, 4.0935],
  [0.2676, 3.8944], [0.3435, 3.6981], [0.4704, 3.5259], [0.6074, 3.3528],
  [0.7120, 3.1685], [0.7287, 2.9667], [0.5509, 2.6481], [0.4148, 2.4787],
  [0.3000, 2.2935], [0.2667, 2.0917], [0.3398, 1.8963], [0.4704, 1.7176],
  [0.6074, 1.5444], [0.7111, 1.3602], [0.7278, 1.1556], [0.6417, 0.9630],
];
