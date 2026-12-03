import type { AvatarConfig } from '@mundoazul/shared';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { prefersReducedMotion } from '../lib/feedback';
import { useVoice } from '../lib/voice/context';
import { colors } from '../theme';
import { AvatarFace, type Expression } from './AvatarFace';

/** Gesto según lo que dice: alegría con "¡…!", pensativo con una pregunta. */
function moodOf(text: string | undefined): Expression {
  if (!text) return 'neutral';
  if (/^¡(muy bien|lo lograste|excelente|felicitaciones|listo)/i.test(text)) return 'orgullo';
  if (text.includes('¡')) return 'feliz';
  if (text.trim().endsWith('?')) return 'pensando';
  return 'neutral';
}

/**
 * La cabeza de tu personaje con vida: flota despacio, salta y se inclina un
 * poco con cada mensaje nuevo, y mientras habla asiente y su aro brilla. La cara
 * en 3D es quieta; el parpadeo, la boca y el gesto solo se ven en el dibujo
 * vectorial de respaldo (si el celular no puede dibujar en 3D). Se usa en todas
 * las burbujas del guía.
 */
export function AvatarHead({
  config,
  size = 72,
  text,
  mood,
  talking,
  ring = colors.azul,
}: {
  config: AvatarConfig;
  size?: number;
  /** Lo que está diciendo: cada texto nuevo hace saltar la cabeza. */
  text?: string;
  mood?: Expression;
  /** Forzar "hablando"; si no, sigue a la voz (o un rato según el largo del texto). */
  talking?: boolean;
  ring?: string;
}) {
  const voice = useVoice();
  const reduce = prefersReducedMotion();
  const [estimated, setEstimated] = useState(false);
  const [mouth, setMouth] = useState(0);
  const [blink, setBlink] = useState(false);
  const isTalking = talking ?? (voice.enabled ? voice.speaking : estimated);

  // Sin voz, "habla" un rato proporcional al texto para que se vea viva.
  useEffect(() => {
    if (!text) return;
    setEstimated(true);
    const t = setTimeout(() => setEstimated(false), Math.min(4500, 500 + text.length * 45));
    return () => clearTimeout(t);
  }, [text]);

  // Boca: se abre y cierra a ritmo de sílabas mientras habla.
  useEffect(() => {
    if (!isTalking) {
      setMouth(0);
      return;
    }
    let open = false;
    const id = setInterval(() => {
      open = !open;
      setMouth(open ? 0.35 + Math.random() * 0.65 : 0.05);
    }, 120);
    return () => clearInterval(id);
  }, [isTalking]);

  // Parpadeo cada pocos segundos.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(
        () => {
          setBlink(true);
          t = setTimeout(() => {
            setBlink(false);
            next();
          }, 130);
        },
        2500 + Math.random() * 2800,
      );
    };
    next();
    return () => clearTimeout(t);
  }, []);

  // Flota, salta y se inclina con cada mensaje; asiente mientras habla.
  const float = useSharedValue(0);
  const pop = useSharedValue(1);
  const tilt = useSharedValue(0);
  const glow = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    float.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [float, reduce]);
  useEffect(() => {
    if (reduce || !text) return;
    pop.value = withSequence(withSpring(1.12, { damping: 6, stiffness: 260 }), withSpring(1, { damping: 9 }));
    tilt.value = withSequence(withTiming(-7, { duration: 110 }), withSpring(0, { damping: 5, stiffness: 180 }));
  }, [text, pop, tilt, reduce]);
  useEffect(() => {
    glow.value = isTalking && !reduce ? withRepeat(withTiming(1, { duration: 520 }), -1, true) : withTiming(0, { duration: 250 });
    if (isTalking && !reduce) tilt.value = withRepeat(withSequence(withTiming(2.5, { duration: 260 }), withTiming(-2.5, { duration: 260 })), -1, true);
    else if (!reduce) tilt.value = withSpring(0);
  }, [isTalking, glow, tilt, reduce]);

  const headStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -3 * float.value }, { scale: pop.value }, { rotate: `${tilt.value}deg` }],
  }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: 0.25 + 0.45 * glow.value, transform: [{ scale: 1 + 0.08 * glow.value }] }));

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, styles.ring, { borderRadius: size * 0.34, borderColor: ring }, ringStyle]} />
      <Animated.View style={[styles.face, { borderRadius: size * 0.3 }, headStyle]}>
        <AvatarFace config={config} size={size} expression={mood ?? moodOf(text)} mouthOpen={mouth} eyesClosed={blink} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 3, margin: -4 },
  face: { overflow: 'hidden', backgroundColor: colors.paper },
});
