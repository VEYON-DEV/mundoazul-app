import { View } from 'react-native';
import Svg from 'react-native-svg';
import { colors } from '../theme';
import { ACTION_GLYPHS, type Action, type ActionGlyphName } from './icon-glyphs-actions';
import { DOMAIN_GLYPHS, type DomainGlyphName } from './icon-glyphs-domain';
import { OBJECT_GLYPHS, type ObjectGlyphName } from './icon-glyphs-objects';
import { paletteFor, type Glyph } from './icon-kit';

/*
 * Íconos de MundoAzul: la familia aprobada (azul rey, dorado y la sombra del
 * logo), dibujada a mano en SVG. Los dibujos viven en `icon-glyphs-*`; aquí se
 * elige el dibujo y su paleta según el color que se pide.
 */

/** Nombres de siempre que ahora dibuja un tema de la familia. */
const ALIASES = {
  yo: 'miniyo',
  escuchar: 'voz',
  candado: 'privacidad',
  zapatilla: 'movimiento',
  reloj: 'latencia',
  rotar: 'girar',
} as const satisfies Record<string, DomainGlyphName | ObjectGlyphName | ActionGlyphName>;

export type IconName = DomainGlyphName | ObjectGlyphName | ActionGlyphName | keyof typeof ALIASES;

/** Todos los nombres válidos (para el banco visual y quien necesite recorrerlos). */
export const ICON_NAMES = [...Object.keys(DOMAIN_GLYPHS), ...Object.keys(OBJECT_GLYPHS), ...Object.keys(ACTION_GLYPHS), ...Object.keys(ALIASES)] as IconName[];

interface Props {
  name: IconName;
  size?: number;
  /**
   * Los gestos (flechas, listo, cerrar…) se pintan de este color. Los demás:
   * con los azules de la app, en sus colores; con un color claro, en blanco y
   * dorado (sobre un fondo azul); con otro color, teñidos de ese tono.
   */
  color?: string;
  /** Sin efecto: cada dibujo trae sus rellenos. Se acepta para no cambiar a quien lo pasa. */
  fill?: string;
}

const ACTIONS: Record<string, Action> = ACTION_GLYPHS;
const PAINTED: Record<string, Glyph> = { ...DOMAIN_GLYPHS, ...OBJECT_GLYPHS };

export function Icon({ name, size = 32, color = colors.ink }: Props) {
  const subject: string = (ALIASES as Record<string, string>)[name] ?? name;
  const action = ACTIONS[subject];
  // Un nombre que no existe (llegado en tiempo de ejecución) deja el cuadro vacío, sin romper la pantalla.
  const glyph = PAINTED[subject];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {action ? action(color) : glyph?.(paletteFor(color))}
      </Svg>
    </View>
  );
}
