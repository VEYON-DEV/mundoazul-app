/*
 * Tokens visuales de MundoAzul (los mismos del prototipo 3D).
 * Accesibilidad: texto base ≥ 18 px, botones ≥ 56 px, contraste ≥ 4.5:1.
 */

export const colors = {
  sky: '#9ED8F7',
  desk: '#DCEBFF',
  ink: '#0E1B3D',
  ink2: '#4A5676',
  paper: '#FFFFFF',
  paper2: '#F3F6FC',
  /** Crema translúcida de lo que flota sobre el 3D: título, globito, paneles y botones del mundo. */
  cream: 'rgba(255,250,240,0.96)',
  azul: '#1D4ED8',
  azulHondo: '#1E3A8A',
  azulSuave: '#E6EEFF',
  sol: '#FCD34D',
  line: '#DCE4F2',
  shade: '#6FB7DF',
  sleep: '#EEF2F8',
  sleepShade: '#C7D0DE',
  ok: '#14532D',
  okSoft: '#DBF2E4',
  /** Verde vivo de "listo" sobre fotos o el 3D (no para texto). */
  okBright: '#22C55E',
  error: '#9F1D2B',
  errorSoft: '#FDE7EA',
} as const;

export const fonts = {
  /** ADN del rediseño (28 nov 2026): títulos en Atkinson Hyperlegible Next 800, la misma familia del texto. */
  display: 'AtkinsonHyperlegibleNext_800ExtraBold',
  body: 'AtkinsonHyperlegibleNext_400Regular',
  bold: 'AtkinsonHyperlegibleNext_700Bold',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.4, color: colors.ink },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.2, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 19, lineHeight: 27, color: colors.ink },
  bodyMuted: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink2 },
  label: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, color: colors.ink },
  kicker: { fontFamily: fonts.display, fontSize: 16, lineHeight: 20, letterSpacing: 0.6, color: colors.ink2 },
} as const;

export const space = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 14, md: 22, lg: 28, pill: 999 } as const;

/** Alto mínimo de cualquier botón tocable. */
export const TOUCH = 64;

/** Degradados (de arriba hacia abajo). */
export const gradients = {
  sky: ['#A9DDFF', '#DCEFFF', '#F5F9FF'],
  dawn: ['#8FD3FF', '#C9E9FF', '#FFF4DE'],
  primary: ['#3B82F6', '#1D4ED8'],
  sun: ['#FFE28A', '#F9B93B'],
  card: ['#FFFFFF', '#F6F9FF'],
  key: ['#FFFFFF', '#EEF4FF'],
  danger: ['#D6455A', '#9F1D2B'],
} as const satisfies Record<string, readonly [string, string, ...string[]]>;

/** Sombras suaves (iOS usa shadow*, Android usa elevation). */
export const shadow = {
  card: {
    shadowColor: '#1E3A8A',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  soft: {
    shadowColor: '#1E3A8A',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  button: {
    shadowColor: '#1D4ED8',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
} as const;

/** Movimiento: rebotes cortos y suaves, nunca bruscos. */
export const motion = {
  press: { damping: 15, stiffness: 320, mass: 0.6 },
  pop: { damping: 12, stiffness: 180 },
  stagger: 70,
} as const;
