import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, Path } from 'react-native-svg';
import { colors } from '../../../theme';
import { PressableScale } from '../../../ui/motion';
import { AGUA } from './comun';

/*
 * Un vaso dibujado en SVG que se llena con una ola animada: cae una gota, el
 * agua sube con un rebote suave y la superficie se mece hasta calmarse. Con
 * "movimiento reducido" el agua aparece sin ola ni gota.
 */

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Contorno del vaso (dibujado en 60 × 80): boca ancha, base angosta y redondeada. */
const VASO = 'M6 6 H54 L49.5 70 Q49 76 43 76 H17 Q11 76 10.5 70 Z';
const ALTO_LLENO = 66;
/** Se recorta el aire alrededor del contorno para que el vaso llene su lugar. */
const MARCO = '4 4 52 74';
/** Alto del vaso por cada punto de ancho. */
export const ALTO_POR_ANCHO = 74 / 52;

/** Superficie del agua: una onda que sube con el nivel (0 vacío, 1 lleno). */
function ola(nivel: number, amp: number, fase: number, alza: number): string {
  'worklet';
  const y0 = 80 - nivel * ALTO_LLENO - alza;
  let d = `M0 ${y0.toFixed(1)}`;
  for (let x = 0; x <= 60; x += 5) d += ` L${x} ${(y0 + amp * Math.sin(x * 0.17 + fase)).toFixed(1)}`;
  return `${d} L60 84 L0 84 Z`;
}

export function Vaso({ n, lleno, ancho, reducir, onPress }: { n: number; lleno: boolean; ancho: number; reducir: boolean; onPress: () => void }) {
  const nivel = useSharedValue(lleno ? 1 : 0);
  const amp = useSharedValue(0);
  const fase = useSharedValue(0);
  const gota = useSharedValue(0);
  const primera = useRef(true);

  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    if (reducir) {
      nivel.value = lleno ? 1 : 0;
      return;
    }
    if (lleno) {
      gota.value = 0;
      gota.value = withTiming(1, { duration: 340, easing: Easing.in(Easing.quad) });
      nivel.value = withDelay(240, withSpring(1, { damping: 12, stiffness: 70 }));
    } else {
      nivel.value = withTiming(0, { duration: 650, easing: Easing.inOut(Easing.quad) });
    }
    amp.value = withSequence(withTiming(4.5, { duration: 300 }), withTiming(0, { duration: 2600, easing: Easing.out(Easing.quad) }));
    fase.value = withTiming(fase.value + Math.PI * 7, { duration: 2900, easing: Easing.linear });
  }, [amp, fase, gota, lleno, nivel, reducir]);

  const frente = useAnimatedProps(() => ({ d: ola(nivel.value, amp.value, fase.value, 0) }));
  const fondo = useAnimatedProps(() => ({ d: ola(nivel.value, amp.value * 0.8, fase.value + 2.2, 2.5) }));
  const gotaStyle = useAnimatedStyle(() => ({
    opacity: gota.value > 0 && gota.value < 1 ? 1 : 0,
    transform: [{ translateY: -ancho * 0.25 + gota.value * ancho * 0.75 }],
  }));

  const alto = Math.round(ancho * ALTO_POR_ANCHO);
  const clip = `vaso-${n}`;

  return (
    <PressableScale
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityLabel={lleno ? `Vaso ${n}, lleno. Tócalo si te equivocaste y quieres quitarlo.` : `Vaso ${n}, vacío. Tócalo cuando tomes un vaso de agua.`}
      accessibilityState={{ checked: lleno }}
      onPress={onPress}
      style={{ width: ancho, height: alto, alignItems: 'center' }}
    >
      <Svg width={ancho} height={alto} viewBox={MARCO}>
        <Defs>
          <ClipPath id={clip}>
            <Path d={VASO} />
          </ClipPath>
        </Defs>
        <Path d={VASO} fill={AGUA.vidrio} />
        <AnimatedPath animatedProps={fondo} fill={AGUA.claro} clipPath={`url(#${clip})`} />
        <AnimatedPath animatedProps={frente} fill={AGUA.medio} clipPath={`url(#${clip})`} />
        <Path d="M13 13 L16.5 64" stroke="#FFFFFF" strokeWidth={3.5} strokeLinecap="round" opacity={0.75} />
        <Path d={VASO} fill="none" stroke={colors.ink} strokeWidth={3} strokeLinejoin="round" />
      </Svg>
      <Animated.View pointerEvents="none" style={[styles.gota, gotaStyle]}>
        <Svg width={16} height={22} viewBox="0 0 16 22">
          <Path d="M8 1 Q16 11 16 14 A8 8 0 0 1 0 14 Q0 11 8 1 Z" fill={AGUA.medio} stroke={colors.ink} strokeWidth={1.5} />
        </Svg>
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  gota: { position: 'absolute', top: 0, alignSelf: 'center' },
});

