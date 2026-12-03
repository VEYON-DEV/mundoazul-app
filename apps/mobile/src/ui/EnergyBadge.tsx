import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { prefersReducedMotion } from '../lib/feedback';
import { fonts, radius, shadow } from '../theme';
import { glintStep } from './energy-glint';
import { PressableScale } from './motion';
import { EnergyGem } from './progress-emblems';

/** Azules de la Energía Azul, del brillo al fondo hondo. */
export const ENERGY = { deep: ['#2F6BEA', '#1E3A8A'], halo: '#93C5FD', rim: 'rgba(191,219,254,0.65)', soft: '#DBEAFE' } as const;

/**
 * Vale 0 y sube a 1 y vuelve, una sola vez, cuando `value` creció desde la
 * última vez que la insignia estuvo a la vista (no al cargar). Va en la
 * pantalla, no en la insignia: lo visto debe durar aunque la insignia se
 * desmonte. `onScreen` dice si la insignia está puesta y sin tapar.
 */
export function useGlint(value: number | undefined, onScreen: boolean): SharedValue<number> {
  const glint = useSharedValue(0);
  const focused = useIsFocused();
  const visible = focused && onScreen;
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    const step = glintStep(seen.current, { value, focused, onScreen, still: prefersReducedMotion() });
    seen.current = step.seen;
    if (!step.play) return;
    glint.value = withSequence(withTiming(1, { duration: 280, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 640, easing: Easing.inOut(Easing.quad) }));
  }, [value, focused, onScreen, glint]);
  // Al ocultarse o desmontarse, un brillo a medias se corta y queda apagado.
  useEffect(() => {
    if (!visible) return;
    return () => {
      cancelAnimation(glint);
      glint.value = 0;
    };
  }, [visible, glint]);
  return glint;
}

/**
 * Tu Energía Azul sobre el mundo: el cristal azul y el número bien grande en
 * una píldora azul honda. Brilla una vez cuando la energía sube (`glint`, de
 * useGlint en la pantalla), nunca en bucle; con movimiento reducido queda quieta.
 */
export function EnergyBadge({ value, glint, onPress }: { value: number | undefined; glint: SharedValue<number>; onPress: () => void }) {
  const gem = useAnimatedStyle(() => ({ transform: [{ scale: 1 + glint.value * 0.16 }, { rotate: `${glint.value * -10}deg` }] }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.25 + glint.value * 0.6, transform: [{ scale: 0.85 + glint.value * 0.35 }] }));
  const shown = value ?? 0;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Energía Azul: ${shown}`}
      accessibilityHint="Te cuento para qué sirve"
      onPress={onPress}
      style={[styles.pill, shadow.button]}
    >
      <LinearGradient colors={ENERGY.deep} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.round]} />
      <View style={styles.well}>
        <Animated.View style={[styles.halo, halo]} />
        <Animated.View style={gem}>
          <EnergyGem size={30} />
        </Animated.View>
      </View>
      <Text style={styles.num} numberOfLines={1}>
        {shown}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 52,
    paddingLeft: 3,
    paddingRight: 13,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: ENERGY.rim,
  },
  round: { borderRadius: radius.pill },
  well: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 36, height: 36, borderRadius: 18, backgroundColor: ENERGY.halo },
  num: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 26, color: '#FFFFFF' },
});
