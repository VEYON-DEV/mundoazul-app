import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { colors, fonts, motion, radius, shadow } from '../theme';

/**
 * Casillas del código. Cada número "salta" al aparecer y, si el código está mal,
 * las casillas se sacuden (cambia `errorCount` para sacudirlas).
 */
export function CodeBoxes({ value, length = 6, errorCount = 0 }: { value: string; length?: number; errorCount?: number }) {
  const shake = useSharedValue(0);

  useEffect(() => {
    if (errorCount === 0) return;
    shake.value = withSequence(
      withTiming(-12, { duration: 55 }),
      withTiming(12, { duration: 55 }),
      withTiming(-8, { duration: 55 }),
      withTiming(8, { duration: 55 }),
      withSpring(0, motion.press),
    );
  }, [errorCount, shake]);

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  return (
    <Animated.View
      style={[styles.row, shakeStyle]}
      accessible
      accessibilityLabel={`Código: ${value.split('').join(' ') || 'vacío'}`}
    >
      {Array.from({ length }, (_, i) => {
        const digit = value[i];
        const active = i === value.length;
        return (
          <View key={i} style={[styles.box, shadow.soft, active && styles.active, digit !== undefined && styles.filled]}>
            {digit !== undefined ? (
              <Animated.Text key={`${i}-${digit}`} entering={ZoomIn.springify().damping(10)} style={styles.digit}>
                {digit}
              </Animated.Text>
            ) : active ? (
              <View style={styles.caret} />
            ) : null}
          </View>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  box: {
    flex: 1,
    height: 72,
    borderRadius: radius.sm,
    borderWidth: 2.5,
    borderColor: '#DDE6F5',
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: { borderColor: '#FFC53D', borderWidth: 4 },
  filled: { backgroundColor: '#F4F8FF' },
  digit: { fontFamily: fonts.bold, fontSize: 34, color: colors.ink },
  caret: { width: 3, height: 32, borderRadius: 2, backgroundColor: colors.azul, opacity: 0.6 },
});
