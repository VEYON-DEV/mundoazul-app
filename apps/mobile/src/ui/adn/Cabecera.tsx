import type { IslandId } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { prefersReducedMotion } from '../../lib/feedback';
import { CIELO } from '../../world/escena-encuadres';
import { aparecer } from './movimiento';

/*
 * Cabecera con escena: el cielo de la isla (degradado) detrás, la escena 3D (viva o su captura)
 * encima y un velo del color de la sección que la funde con lo de abajo. Mientras la escena carga
 * o si el celular no puede dibujarla, se ve solo el cielo: nunca queda un hueco.
 */
export function Cabecera({
  isla,
  alto,
  velo,
  veloDesde = 0.55,
  veloArriba,
  children,
  style,
  y,
}: {
  isla: IslandId;
  alto: number;
  /** Color con el que se funde abajo (el del panel o la sección). */
  velo?: string;
  /** Desde qué fracción del alto empieza el velo (0 arriba, 1 abajo). */
  veloDesde?: number;
  /** Sombra suave arriba para leer «Volver» y el título sobre el cielo. */
  veloArriba?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Lo que subió la lámina (`Panel` con `y`): la escena se aleja más despacio que ella. */
  y?: SharedValue<number>;
}) {
  const [cieloA, cieloB] = CIELO[isla];
  const reducir = prefersReducedMotion();
  const alejar = useAnimatedStyle(() => (y && !reducir ? { transform: [{ translateY: -Math.min(y.value, alto) * 0.35 }] } : {}));
  return (
    <Animated.View pointerEvents="none" style={[styles.cabecera, { height: alto }, style, alejar]}>
      <LinearGradient colors={[cieloA, cieloB]} style={StyleSheet.absoluteFill} />
      {children ? (
        <Animated.View entering={aparecer(320)} style={StyleSheet.absoluteFill}>
          {children}
        </Animated.View>
      ) : null}
      {veloArriba ? <LinearGradient colors={[veloArriba, 'transparent']} locations={[0, 1]} style={[StyleSheet.absoluteFill, { bottom: '62%' }]} /> : null}
      {velo ? <LinearGradient colors={['transparent', velo]} locations={[veloDesde, 1]} style={StyleSheet.absoluteFill} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cabecera: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
});
