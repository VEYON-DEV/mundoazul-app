import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect } from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { HeadPhase } from '../../features/companion3d/head-motion';
import { colors, fonts, gradients, radius, shadow } from '../../theme';
import { Icon } from '../../ui/icons';
import { HOLD_MS } from './head-input-gesture';
import type { CancelToward, HeadStage } from './use-head-gesture';
import { PulseRings } from './visuals';

/*
 * Lo que se ve de la cabeza como control: un plato redondo con la cabeza viva
 * (o el micrófono de siempre si no se puede dibujar), su anillo de color por
 * momento, el anillo que se llena mientras se arma la escucha y la zona para
 * cancelar mientras se mantiene. El significado nunca depende solo del color:
 * la tarjeta del asistente y el lector lo dicen con palabras.
 */

const RING: Record<HeadPhase, string> = {
  idle: colors.paper,
  listening: colors.azul,
  thinking: colors.sol,
  talking: colors.azulHondo,
  error: colors.error,
};
/** El fondo de los retratos del personaje (AvatarFace), para que la cabeza se lea igual en todas partes. */
const BACKDROP = ['#BFE3FF', '#E9F5FF'] as const;
const BORDER = 3;
/** Ancho mínimo de una pista al costado, aunque la cabeza quede casi contra el borde. */
const HIT_MIN = 120;

export function HeadPlate({
  size,
  phase,
  stage,
  live,
  still,
  focused,
  children,
}: {
  size: number;
  phase: HeadPhase;
  stage: HeadStage;
  /** true: dentro va la cabeza 3D; false: el micrófono de siempre, sin cara. */
  live: boolean;
  still: boolean;
  /** Foco de teclado: un anillo dorado por fuera. */
  focused: boolean;
  children: ReactNode;
}) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  const ring = stage === 'arming' ? colors.sol : RING[phase];
  return (
    <>
      <PulseRings active={phase === 'listening'} size={size} color={colors.azul} still={still} />
      {stage === 'arming' ? <ArmingRing size={size} still={still} /> : null}
      {focused ? <View pointerEvents="none" style={[styles.focus, { width: size + 12, height: size + 12, borderRadius: size / 2 + 6 }]} /> : null}
      <View style={[round, shadow.button, styles.base, stage === 'moving' && styles.lifted]}>
        <View style={[round, styles.clip, { borderColor: ring, borderWidth: phase === 'idle' && stage !== 'arming' ? BORDER : BORDER + 1 }]}>
          <LinearGradient
            colors={live ? BACKDROP : phase === 'listening' ? [colors.azulHondo, colors.azulHondo] : gradients.primary}
            style={StyleSheet.absoluteFill}
          />
          {children}
        </View>
      </View>
    </>
  );
}

/** El dedo bajó: un anillo dorado se cierra en HOLD_MS; quieto con movimiento reducido. */
function ArmingRing({ size, still }: { size: number; still: boolean }) {
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    t.value = withTiming(1, { duration: HOLD_MS, easing: Easing.out(Easing.quad) });
    return () => cancelAnimation(t);
  }, [t, still]);
  const style = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * t.value, transform: [{ scale: 1.18 - 0.1 * t.value }] }));
  const d = size + 8;
  return <Animated.View pointerEvents="none" style={[styles.arming, { width: d, height: d, borderRadius: d / 2, margin: -4 }, style]} />;
}

/**
 * Mientras se mantiene: deslizar hacia arriba (o hacia abajo, si arriba no cabe)
 * cancela; la flecha y la ✕ lo dicen. Se enciende al acercarse (lift 0..1). Va al
 * costado de la cabeza que da al centro, a su altura: arriba o abajo de ella se
 * pone el globo del asistente. No recibe toques, así no tapa ningún control.
 */
export function CancelHint({ size, lift, side, reach, toward }: { size: number; lift: number; side: 'left' | 'right'; reach: number; toward: CancelToward }) {
  const near = lift >= 0.6;
  const fg = near ? colors.paper : colors.error;
  return (
    <Pill side={side} size={size} reach={reach} style={[styles.cancel, near && styles.cancelNear]}>
      <View style={toward === 'up' && styles.up}>
        <Icon name="abajo" size={20} color={fg} />
      </View>
      <Text style={[styles.hintText, { color: fg }]} numberOfLines={1}>
        ✕
      </Text>
    </Pill>
  );
}

type Place = { size: number; side: 'left' | 'right'; high: boolean; reach: number };

/** La cabeza de la tarjeta no se mueve: si el dedo la arrastra, se dice cómo hablarle. */
export function StillHint(place: Place) {
  return (
    <Notice {...place} wide={240} style={styles.still}>
      <Text style={[styles.hintText, styles.stillText]}>Mantenla quieta para hablar</Text>
    </Notice>
  );
}

/** La cabeza 3D no se pudo dibujar: se dice con palabras que hablar sigue igual; nunca otra cara. */
export function FailHint(place: Place) {
  return (
    <Notice {...place} wide={280} style={styles.fail}>
      <Text style={[styles.hintText, styles.failText]}>No puedo mostrar a tu personaje. Igual puedes tocar aquí para hablar.</Text>
    </Notice>
  );
}

/**
 * Avisos de varias líneas: debajo de la cabeza si está en la mitad de arriba
 * (encima si no), hacia el centro y sin salirse de la pantalla. Al costado
 * taparían lo que va junto a la cabeza (los botones del globo).
 */
function Notice({ size, side, high, reach, wide, style, children }: Place & { wide: number; style: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.notice, shadow.soft, high ? { top: size + 10 } : { bottom: size + 10 }, side === 'right' ? { right: 0 } : { left: 0 }, { width: Math.max(size, Math.min(wide, reach)) }, style]}
    >
      {children}
    </View>
  );
}

/**
 * Al costado de la cabeza que da al centro (side: dónde está la cabeza), centrada
 * en su altura y sin salirse. Ancho explícito: sin él, Android lo mediría con el
 * ancho de la cabeza.
 */
function Pill({ side, size, reach, style, children }: { side: 'left' | 'right'; size: number; reach: number; style: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.beside,
        { width: Math.max(HIT_MIN, Math.min(220, reach - size - 10)) },
        side === 'right' ? { right: size + 10, alignItems: 'flex-end' } : { left: size + 10, alignItems: 'flex-start' },
      ]}
    >
      <View style={[styles.hint, shadow.soft, style]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.paper },
  lifted: { transform: [{ scale: 1.06 }] },
  clip: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  arming: { position: 'absolute', borderWidth: 3, borderColor: colors.sol },
  focus: { position: 'absolute', margin: -6, borderWidth: 3, borderColor: colors.sol },
  beside: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 2,
    backgroundColor: colors.paper,
  },
  cancel: { borderColor: colors.error },
  cancelNear: { backgroundColor: colors.error },
  notice: { position: 'absolute', padding: 12, borderRadius: radius.md, borderWidth: 2 },
  still: { borderColor: colors.azul, backgroundColor: colors.paper },
  stillText: { color: colors.azulHondo },
  fail: { borderColor: colors.error, backgroundColor: colors.errorSoft },
  failText: { color: colors.error },
  up: { transform: [{ rotate: '180deg' }] },
  hintText: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
});
