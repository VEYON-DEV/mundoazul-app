import type { ReactNode } from 'react';
import { Path } from 'react-native-svg';
import { line, round } from './icon-kit';

/*
 * Los gestos de interfaz (flechas, listo, cerrar, deshacer, girar): siluetas
 * gruesas de un solo color, el que pide quien las usa (blanco sobre un botón
 * azul, verde de listo, gris de flecha secundaria).
 */

export type Action = (color: string) => ReactNode;

export const ACTION_GLYPHS = {
  izquierda: (c) => <Path d="M40 11L19 32L40 53" {...line(c, 10)} />,
  derecha: (c) => <Path d="M24 11L45 32L24 53" {...line(c, 10)} />,
  abajo: (c) => <Path d="M11 23L32 44L53 23" {...line(c, 10)} />,
  atras: (c) => <Path d="M53 32H15M29 16L13 32L29 48" {...line(c, 8.5)} />,
  check: (c) => <Path d="M11 33L25 47L53 18" {...line(c, 10)} />,
  cerrar: (c) => <Path d="M16 16L48 48M48 16L16 48" {...line(c, 10)} />,
  mas: (c) => <Path d="M32 12V52M12 32H52" {...line(c, 10)} />,
  deshacer: (c) => (
    <>
      <Path d="M24 22H39a15 15 0 0 1 0 30H26" {...line(c, 8.5)} />
      <Path d="M27 10L13 22L27 34Z" {...round(c, 3)} />
    </>
  ),
  girar: (c) => (
    <>
      <Path d="M32 13A19 19 0 1 0 48.45 22.5" {...line(c, 8)} />
      <Path d="M28 4L42 13L28 22Z" {...round(c, 3)} />
    </>
  ),
} satisfies Record<string, Action>;

export type ActionGlyphName = keyof typeof ACTION_GLYPHS;
