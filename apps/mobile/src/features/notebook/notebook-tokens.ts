/*
 * Tokens del cuaderno: la hoja crema sobre el cielo azul noche, el lomo azul
 * con argollas doradas y la cinta separadora. Son los colores de la marca
 * (azul rey, dorado y la crema de los paneles de la casa) con nombre de su papel.
 */

export const notebook = {
  /** La hoja: crema cálida, la misma de los paneles de la casa. */
  sheet: '#FFF8EC',
  /** Tarjeta de un dato sobre la hoja: un poco más clara para separarse. */
  card: '#FFFDF8',
  /** Pauta y bordes suaves de la hoja. */
  rule: '#EADCC3',
  /** Bordes que deben verse (campo, opción sin elegir). */
  ruleStrong: '#CDB894',
  /** Lomo del cuaderno, como el cuerpo del ícono. */
  spine: '#2456D3',
  spineShade: '#1E3A8A',
  /** Dorado de la marca: argollas, cinta y destellos. */
  gold: '#FFC53D',
  goldShade: '#E3A21A',
  star: '#8DBBFF',
  /** Velo detrás de un diálogo: la hoja se ve atenuada, sin desaparecer. */
  scrim: 'rgba(12,30,74,0.62)',
  /** Fondo del aviso de salud y de lo informativo. */
  infoBack: '#E6EEFF',
  /** «No sé si se guardó»: ámbar, ni éxito ni error. */
  warnBack: '#FFF1CF',
  warnInk: '#6A4300',
  /** Pista de las pestañas: la hoja un tono más hondo. */
  tabTrack: '#F1E4CC',
  /** Tinte de cada grupo de la ficha (cabecera y recuadro de sus íconos). */
  healthTint: '#E6EEFF',
  practiceTint: '#FFF0C9',
  /** Lo que solo se lee (el cuestionario del comienzo). */
  archive: '#F8F1E4',
  /** La entrada pedida por el asistente: dorado suave detrás, borde dorado. */
  markBack: '#FFF6DC',
  /** Borde de Quitar. */
  dangerRule: '#E7B9C0',
  /** Borde de lo azul suave (Volver, Cambiar). */
  softRule: '#C9D8F7',
  /** Azul de la cabecera de la ficha (como el lomo, de arriba hacia abajo). */
  hero: ['#2A5FE0', '#1E3A8A'] as const,
  heroMuted: '#DCE7FF',
} as const;

/** Tamaño mínimo de lo tocable dentro de la hoja (los botones grandes de la app usan 64). */
export const TOUCH_MIN = 52;
