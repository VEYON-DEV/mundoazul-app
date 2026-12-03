import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

/** Islita flotante de bloques (como las del mundo) para poner a Pico encima. */
export function MiniIsland({ width = 220, children }: { width?: number; children?: ReactNode }) {
  const reduce = useReducedMotion();
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    float.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [float, reduce]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * float.value }] }));
  const shadowStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 - 0.08 * float.value }], opacity: 0.18 - 0.06 * float.value }));
  const h = width * 0.16;

  return (
    <View style={{ alignItems: 'center' }}>
      <Animated.View style={[{ alignItems: 'center' }, style]}>
        <View style={{ marginBottom: -h * 0.5 - 16, zIndex: 1 }}>{children}</View>
        <LinearGradient colors={['#8FDB6E', '#5DB548']} style={[styles.grass, { width, height: h, borderRadius: h * 0.45 }]} />
        <LinearGradient colors={['#C99460', '#8E5E36']} style={[styles.dirt, { width: width * 0.86, height: h * 1.5 }]}>
          <View style={[styles.notch, { left: '12%', top: '30%' }]} />
          <View style={[styles.notch, { left: '58%', top: '15%' }]} />
          <View style={[styles.notch, { left: '36%', top: '58%' }]} />
        </LinearGradient>
        <View style={[styles.tip, { width: width * 0.4, height: h * 0.8 }]} />
      </Animated.View>
      <Animated.View style={[styles.shadow, { width: width * 0.6 }, shadowStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  grass: { zIndex: 1 },
  dirt: { marginTop: -8, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: 'hidden' },
  notch: { position: 'absolute', width: 18, height: 14, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.12)' },
  tip: { backgroundColor: '#8E5E36', borderBottomLeftRadius: 40, borderBottomRightRadius: 40, marginTop: -2 },
  shadow: { height: 14, borderRadius: 999, backgroundColor: '#1E3A8A', marginTop: 16 },
});
