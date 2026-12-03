import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { VALLE } from './movement-kit';

/*
 * Dibujos de las formas de hacer la rutina, con el trazo grueso de los
 * íconos de MundoAzul: la persona en el naranja hondo del Valle y la silla
 * en un naranja más suave.
 */

const CHAIR = VALLE.borde;
const PERSON = VALLE.hondo;
const STROKE = { fill: 'none', strokeWidth: 5.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Sentado en la silla. */
export function SeatedGlyph({ size }: { size: number }) {
  return (
    <Glyph size={size}>
      <Path d="M44 18 V56 M22 40 H44 M24 40 V56" stroke={CHAIR} {...STROKE} />
      <Circle cx={33} cy={12} r={6.5} fill={PERSON} />
      <Path d="M35 20 L37 36 H20 L19 53 H12 M36 24 L28 33" stroke={PERSON} {...STROKE} />
    </Glyph>
  );
}

/** Sentado con los brazos arriba: las piernas, tenues, no se mueven. */
export function TorsoGlyph({ size }: { size: number }) {
  return (
    <Glyph size={size}>
      <Path d="M46 24 V58 M24 44 H46 M26 44 V58" stroke={CHAIR} {...STROKE} />
      <Path d="M37 42 H22 L21 57 H14" stroke={PERSON} opacity={0.4} {...STROKE} />
      <Circle cx={34} cy={18} r={6} fill={PERSON} />
      <Path d="M35 27 L37 42 M35 30 L20 12 M35 30 L50 12" stroke={PERSON} {...STROKE} />
    </Glyph>
  );
}

/** De pie, agarrado del respaldo de la silla. */
export function StandingGlyph({ size }: { size: number }) {
  return (
    <Glyph size={size}>
      <Path d="M42 22 V56 M42 40 H57 M55 40 V56" stroke={CHAIR} {...STROKE} />
      <Circle cx={20} cy={10} r={6.5} fill={PERSON} />
      <Path d="M20 18 V36 L15 55 M20 36 L26 55 M20 23 L40 23 M20 24 L13 33" stroke={PERSON} {...STROKE} />
    </Glyph>
  );
}

function Glyph({ size, children }: { size: number; children: ReactNode }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {children}
      </Svg>
    </View>
  );
}
