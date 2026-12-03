import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { tap } from '../lib/feedback';
import { motion } from '../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Cuánto se achica al presionar (1 = nada). */
  scaleTo?: number;
  /** Vibración suave al tocar. */
  haptic?: boolean;
};

/** Botón que se hunde un poquito al tocarlo y rebota al soltar. */
export function PressableScale({ children, style, scaleTo = 0.96, haptic = true, onPress, onPressIn, onPressOut, ...rest }: Props) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        scale.value = withSpring(scaleTo, motion.press);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, motion.press);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) tap();
        onPress?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * Aparece subiendo suavemente. `order` escalona varios elementos de la misma
 * pantalla. Con "movimiento reducido" del sistema solo aparece, sin desplazarse.
 */
export function Appear({ children, order = 0, style }: { children: ReactNode; order?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.delay(order * motion.stagger).springify().damping(18)} style={style}>
      {children}
    </Animated.View>
  );
}
