import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { VALLE } from './movement-kit';
import type { Pose } from './sppb';

/*
 * Dibujos de Mi prueba física, con el trazo de los íconos de MundoAzul: dónde van
 * los pies en cada postura (vistos desde arriba; en dorado el que se mueve),
 * los 4 metros y pararse con los brazos cruzados.
 */

/** Naranja suave de la silla y de las líneas de la pista; la persona y los pies, en naranja hondo. */
const SOFT = VALLE.borde;
const INK = VALLE.hondo;
const GOLD = '#F2B233';
const STROKE = { fill: 'none', strokeWidth: 5.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Planta del pie, 44 de largo, más ancha adelante; el dedo gordo va hacia adentro. */
const SOLE = 'M0 -22 C9 -22 11 -8 9.5 5 C8.5 14 6 22 0 22 C-6 22 -8.5 14 -9.5 5 C-11 -8 -9 -22 0 -22 Z';

function Foot({ x, y, inner, moving }: { x: number; y: number; inner: 1 | -1; moving: boolean }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Path d={SOLE} fill={moving ? GOLD : INK} />
      <Circle cx={inner * 4.5} cy={-25} r={4.2} fill={moving ? GOLD : INK} />
      <Circle cx={inner * -3.5} cy={-24} r={3} fill={moving ? GOLD : INK} />
    </G>
  );
}

/** Juntos, medio paso (el talón al lado del dedo gordo) y en línea (el talón tocando la punta). */
const FEET: Record<Pose, { left: readonly [number, number]; right: readonly [number, number] }> = {
  juntos: { left: [50, 64], right: [70, 64] },
  semi: { left: [50, 82], right: [70, 42] },
  tandem: { left: [60, 86], right: [60, 38] },
};

export function FeetGlyph({ pose, size }: { pose: Pose; size: number }) {
  const { left, right } = FEET[pose];
  return (
    <Glyph size={size} box={120}>
      <Circle cx={60} cy={62} r={56} fill={VALLE.suave} />
      <Foot x={left[0]} y={left[1]} inner={1} moving={false} />
      <Foot x={right[0]} y={right[1]} inner={-1} moving={pose !== 'juntos'} />
    </Glyph>
  );
}

/** La pista de 4 metros: salida, meta y, al caminar, la huella que avanza. */
export function TrackGlyph({ width, walking }: { width: number; walking: boolean }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={width} height={width * 0.34} viewBox="0 0 240 82">
        <Path d="M22 58 H218" stroke={VALLE.suave} strokeWidth={16} strokeLinecap="round" />
        <Path d="M22 58 H218" stroke={SOFT} strokeWidth={3} strokeDasharray="10 9" strokeLinecap="round" />
        <Path d="M22 62 V18 L44 26 L22 34" stroke={INK} {...STROKE} fill={VALLE.suave} />
        <Path d="M218 62 V18 L240 26 L218 34" stroke={walking ? GOLD : INK} {...STROKE} fill={walking ? '#FFF1C9' : VALLE.suave} />
        <SvgText x={120} y={40} fontSize={26} fontWeight="bold" fill={INK} textAnchor="middle">
          4 m
        </SvgText>
      </Svg>
    </View>
  );
}

/** Sentado con los brazos cruzados sobre el pecho: así se para, sin las manos. */
export function ArmsCrossedGlyph({ size, standing = false }: { size: number; standing?: boolean }) {
  return (
    <Glyph size={size} box={64}>
      <Path d="M46 20 V58 M24 42 H46 M26 42 V58" stroke={SOFT} {...STROKE} />
      {standing ? (
        <>
          <Circle cx={24} cy={8} r={6} fill={INK} />
          <Path d="M24 16 V36 L20 57 M24 36 L29 57" stroke={INK} {...STROKE} />
          <Path d="M16 22 L31 28 M32 22 L17 28" stroke={GOLD} {...STROKE} />
        </>
      ) : (
        <>
          <Circle cx={35} cy={13} r={6} fill={INK} />
          <Path d="M37 21 L39 38 H22 L21 55 H14" stroke={INK} {...STROKE} />
          <Path d="M29 25 L44 31 M45 25 L30 31" stroke={GOLD} {...STROKE} />
        </>
      )}
    </Glyph>
  );
}

function Glyph({ size, box, children }: { size: number; box: number; children: ReactNode }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`}>
        {children}
      </Svg>
    </View>
  );
}
