import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { gradients } from '../theme';

type Sky = keyof Pick<typeof gradients, 'sky' | 'dawn'>;

/** Cielo en degradado con nubes de bloques que pasan despacio, detrás de todo. */
export function SkyBackground({ variant = 'sky', clouds = true }: { variant?: Sky; clouds?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={gradients[variant]} style={StyleSheet.absoluteFill} />
      {clouds ? (
        <>
          <Cloud top={56} scale={1} duration={46000} offset={0.15} />
          <Cloud top={150} scale={0.7} duration={62000} offset={0.65} />
          <Cloud top={260} scale={0.55} duration={54000} offset={0.4} />
        </>
      ) : null}
    </View>
  );
}

const TRAVEL = 520;

export function Cloud({ top, scale, duration, offset }: { top: number; scale: number; duration: number; offset: number }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(offset);

  useEffect(() => {
    if (reduce) return;
    // Cruza la pantalla desde donde empieza y vuelve a entrar por la izquierda.
    x.value = withRepeat(withTiming(offset + 1, { duration, easing: Easing.linear }), -1, false);
  }, [duration, offset, reduce, x]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: ((x.value % 1) * TRAVEL) - 160 }, { scale }],
  }));

  return (
    <Animated.View style={[styles.cloud, { top }, style]}>
      <View style={[styles.puff, { width: 120, height: 34, left: 0, top: 22 }]} />
      <View style={[styles.puff, { width: 64, height: 40, left: 22, top: 0 }]} />
      <View style={[styles.puff, { width: 50, height: 30, left: 66, top: 8 }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cloud: { position: 'absolute', left: 0, width: 120, height: 56, opacity: 0.85 },
  puff: { position: 'absolute', backgroundColor: '#FFFFFF', borderRadius: 12 },
});
