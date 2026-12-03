import { View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { DOMAIN_GLYPHS } from './icon-glyphs-domain';
import { paletteFor } from './icon-kit';

/*
 * Los dibujitos de los controles de la música, de la familia de íconos de
 * MundoAzul. Son solo dibujo: el nombre de cada botón lo lleva el botón.
 */

export type MusicGlyphName = 'nota' | 'nota-apagada' | 'play' | 'pausa' | 'anterior' | 'siguiente';

/** El trazo común de los dibujitos (algunos lo engrosan). */
const stroke = (color: string) => ({ stroke: color, strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;

export function MusicGlyph({ name, size = 24, color }: { name: MusicGlyphName; size?: number; color: string }) {
  const s = stroke(color);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {glyph(name, s, color)}
      </Svg>
    </View>
  );
}

function glyph(name: MusicGlyphName, s: ReturnType<typeof stroke>, color: string) {
  switch (name) {
    case 'nota':
      return DOMAIN_GLYPHS.musica(paletteFor(color));
    case 'nota-apagada':
      // La misma nota, tenue y cruzada.
      return (
        <>
          <G opacity={0.45}>{DOMAIN_GLYPHS.musica(paletteFor(color))}</G>
          <Path d="M8 8 L56 56" {...s} strokeWidth={6} />
        </>
      );
    case 'play':
      return <Path d="M22 14 L50 32 L22 50 Z" fill={color} {...s} />;
    case 'pausa':
      return <Path d="M22 14 V50 M42 14 V50" fill="none" {...s} strokeWidth={9} />;
    case 'anterior':
      return (
        <>
          <Path d="M16 14 V50" fill="none" {...s} strokeWidth={7} />
          <Path d="M50 14 L24 32 L50 50 Z" fill={color} {...s} />
        </>
      );
    case 'siguiente':
      return (
        <>
          <Path d="M48 14 V50" fill="none" {...s} strokeWidth={7} />
          <Path d="M14 14 L40 32 L14 50 Z" fill={color} {...s} />
        </>
      );
  }
}
