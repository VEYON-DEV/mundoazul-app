import { mixHex } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { limaHour, nightAmount } from '../lib/lima-time';
import { colors } from '../theme';
import { Cloud } from './SkyBackground';
import { lighten } from './SphereRing';

/**
 * Fondo con vida para las pantallas de cada isla: cielo teñido con el color
 * de la isla, sol o luna según la hora de Lima, nubes que pasan y colinas con
 * arbolitos de bloques, como un pedacito del mundo detrás de la actividad.
 */
/** ¿Es de noche en Lima? El fondo se oscurece y los textos encima van claros. */
export const isNightNow = () => nightAmount(limaHour()) > 0.5;

export function SceneBackground({ tint = colors.azul, hills = true }: { tint?: string; hills?: boolean }) {
  const night = isNightNow();
  const sky: [string, string, string] = night
    ? ['#16234F', mixHex('#2C3D7A', tint.toUpperCase(), 0.15), '#4A5A92']
    : [mixHex('#8FD0FF', tint.toUpperCase(), 0.18), lighten(tint, 0.86), '#F7FAFF'];
  const hill = (k: number) => (night ? mixHex('#1F2D5A', tint.toUpperCase(), 0.25 + k * 0.1) : lighten(tint, k));
  const trunk = night ? '#3A3550' : '#8B5A3C';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={sky} style={StyleSheet.absoluteFill} />
      <Svg style={styles.sunWrap} width={150} height={150} viewBox="0 0 150 150">
        {night ? (
          <>
            {[
              [18, 30],
              [60, 14],
              [100, 40],
              [130, 18],
              [40, 70],
              [120, 90],
            ].map(([x, y]) => (
              <Rect key={`${x}-${y}`} x={x} y={y} width={4} height={4} fill="#FFF6D8" opacity={0.85} />
            ))}
            <Circle cx={92} cy={62} r={24} fill="#FFF3C4" />
            <Circle cx={103} cy={54} r={22} fill={sky[0]} />
          </>
        ) : (
          <>
            <Circle cx={92} cy={58} r={44} fill="#FFE9A8" opacity={0.45} />
            <Circle cx={92} cy={58} r={28} fill="#FFD66B" />
          </>
        )}
      </Svg>
      {night ? null : (
        <>
          <Cloud top={70} scale={0.9} duration={52000} offset={0.1} />
          <Cloud top={170} scale={0.6} duration={68000} offset={0.6} />
        </>
      )}
      {hills ? (
      <Svg style={styles.hills} width="100%" height="100%" viewBox="0 0 400 220" preserveAspectRatio="none">
        <Path d="M0 90 Q70 40 150 80 T300 70 T400 60 V220 H0 Z" fill={hill(0.62)} />
        {[
          [70, 66],
          [250, 74],
          [330, 64],
        ].map(([x, y]) => (
          <BlockTree key={x} x={x!} y={y!} leaf={hill(0.3)} trunk={trunk} />
        ))}
        <Path d="M0 130 Q90 90 200 120 T400 110 V220 H0 Z" fill={hill(0.45)} />
        {[
          [36, 112],
          [180, 116],
        ].map(([x, y]) => (
          <BlockTree key={x} x={x!} y={y!} leaf={hill(0.18)} trunk={trunk} big />
        ))}
        <Path d="M0 170 Q120 140 240 165 T400 155 V220 H0 Z" fill={hill(0.32)} />
      </Svg>
      ) : null}
    </View>
  );
}

/** Arbolito de bloques, como los del mundo 3D. */
function BlockTree({ x, y, leaf, trunk, big = false }: { x: number; y: number; leaf: string; trunk: string; big?: boolean }) {
  const s = big ? 1.4 : 1;
  return (
    <>
      <Rect x={x - 2 * s} y={y - 10 * s} width={4 * s} height={10 * s} fill={trunk} />
      <Rect x={x - 9 * s} y={y - 26 * s} width={18 * s} height={18 * s} rx={2} fill={leaf} />
      <Rect x={x - 5 * s} y={y - 33 * s} width={10 * s} height={9 * s} rx={2} fill={leaf} />
    </>
  );
}

const styles = StyleSheet.create({
  sunWrap: { position: 'absolute', top: 30, right: 0 },
  hills: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '38%' },
});
