import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

const COLORS = ['#3B82F6', '#F2B233', '#2E9E5B', '#E8643C', '#8C6CF0', '#16A0B8', '#C23A6B'];
const COUNT = 18;

/** Confeti de cubitos que salta desde el centro. Cambia `burst` para lanzarlo otra vez. */
export function Celebration({ burst }: { burst: number }) {
  const reduce = useReducedMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => {
        const angle = (i / COUNT) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 110 + Math.random() * 90;
        return {
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 60,
          spin: (Math.random() - 0.5) * 540,
          size: 10 + Math.random() * 8,
          color: COLORS[i % COLORS.length]!,
          delay: Math.random() * 80,
        };
      }),
    // Piezas nuevas en cada estallido.
    [burst],
  );
  if (burst === 0 || reduce) return null;
  return (
    <View style={styles.layer} pointerEvents="none">
      {pieces.map((p, i) => (
        <Piece key={`${burst}-${i}`} {...p} />
      ))}
    </View>
  );
}

function Piece({ dx, dy, spin, size, color, delay }: { dx: number; dy: number; spin: number; size: number; color: string; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(0, t.value - 0.6) / 0.4,
    transform: [
      { translateX: dx * t.value },
      // Sube y luego cae un poco, como lanzado.
      { translateY: dy * t.value + 140 * t.value * t.value },
      { rotate: `${spin * t.value}deg` },
      { scale: 0.6 + 0.4 * Math.min(1, t.value * 3) },
    ],
  }));
  return <Animated.View style={[styles.piece, { width: size, height: size, backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', zIndex: 50 },
  piece: { position: 'absolute', borderRadius: 3 },
});
