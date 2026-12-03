import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors, fonts, radius } from '../../theme';
import { Icon } from '../../ui/icons';

/** Micrófono con el mismo trazo grueso y redondeado de los íconos de MundoAzul. */
export function MicGlyph({ size = 32, color }: { size?: number; color: string }) {
  const s = { stroke: color, strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Rect x={22} y={6} width={20} height={34} rx={10} fill="rgba(255,255,255,0.25)" {...s} />
        <Path d="M12 30 Q12 50 32 50 Q52 50 52 30 M32 50 V58 M22 58 H42" fill="none" {...s} />
      </Svg>
    </View>
  );
}

/**
 * Halo fino que respira despacio alrededor mientras se escucha: apenas crece y
 * se aclara, una respiración cada 2,4 s. Con movimiento reducido (`still`)
 * queda quieto. Corre en el hilo de animación (sin JS).
 */
export function PulseRings({ active, size, color, still }: { active: boolean; size: number; color: string; still: boolean }) {
  if (!active) return null;
  return <Halo size={size} color={color} still={still} />;
}

const BREATH_MS = 1200;

function Halo({ size, color, still }: { size: number; color: string; still: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) {
      t.value = 0;
      return;
    }
    t.value = withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(t);
  }, [t, still]);
  const style = useAnimatedStyle(() => ({ opacity: 0.6 - t.value * 0.3, transform: [{ scale: 1 + t.value * 0.06 }] }));
  const d = size + 12;
  return <Animated.View pointerEvents="none" style={[styles.ring, { width: d, height: d, borderRadius: d / 2, borderColor: color, margin: -6 }, style]} />;
}

/** Qué está haciendo tu personaje: escucha, piensa, habla, espera o algo falló. */
export type StatusKind = 'listening' | 'thinking' | 'speaking' | 'idle' | 'error';

/**
 * Etiqueta de estado de la tarjeta del asistente: palabra clara y una señal
 * que se mueve (punto que late, puntos que esperan, barras de voz). El
 * significado nunca depende solo del color ni del movimiento.
 */
export function StatusBadge({ kind, label, still }: { kind: StatusKind; label: string; still: boolean }) {
  const fg = kind === 'error' ? colors.error : colors.azulHondo;
  return (
    <View style={[styles.badge, { backgroundColor: kind === 'error' ? colors.errorSoft : colors.azulSuave }]}>
      {kind === 'error' ? <Icon name="alerta" size={22} color={fg} fill="transparent" /> : null}
      {kind === 'listening' || kind === 'thinking' || kind === 'speaking' ? <Signal kind={kind} still={still} /> : null}
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

const BEAT_MS = 420;
/** La luz de "te escucho" late lento y poco: está atenta, no apura. */
const LISTEN_MS = 1100;

/** Tres marcas que se mueven por turno; con movimiento reducido quedan quietas. */
function Signal({ kind, still }: { kind: 'listening' | 'thinking' | 'speaking'; still: boolean }) {
  const count = kind === 'listening' ? 1 : 3;
  return (
    <View style={styles.signal} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <Beat key={i} kind={kind} delay={i * (BEAT_MS / 3)} still={still} />
      ))}
    </View>
  );
}

function Beat({ kind, delay, still }: { kind: 'listening' | 'thinking' | 'speaking'; delay: number; still: boolean }) {
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      t.value = 1;
      return;
    }
    const ms = kind === 'listening' ? LISTEN_MS : BEAT_MS;
    t.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: ms }), withTiming(0, { duration: ms })), -1));
    return () => cancelAnimation(t);
  }, [t, delay, still, kind]);
  const style = useAnimatedStyle(() =>
    kind === 'speaking'
      ? { transform: [{ scaleY: 0.35 + 0.65 * t.value }] }
      : kind === 'thinking'
        ? { opacity: 0.3 + 0.7 * t.value }
        : { opacity: 0.7 + 0.3 * t.value, transform: [{ scale: 0.88 + 0.12 * t.value }] },
  );
  return <Animated.View style={[kind === 'speaking' ? styles.bar : kind === 'thinking' ? styles.dot : styles.live, style]} />;
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderWidth: 2.5 },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 36, paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill },
  badgeText: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, flexShrink: 1 },
  signal: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 18 },
  live: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.error },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.azulHondo },
  bar: { width: 4, height: 18, borderRadius: 2, backgroundColor: colors.azulHondo },
});
