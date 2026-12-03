import { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { prefersReducedMotion } from '../../lib/feedback';

/*
 * Confeti que cae despacito y sin parar detrás de la celebración (solo transform y opacidad, en el
 * hilo de UI). Con «reducir movimiento» no se muestra.
 */

const COLORES = ['#FFC53D', '#FFFFFF', '#8FC2FF', '#FF8A65', '#FFE08A'];

export function Confeti({ piezas = 22 }: { piezas?: number }) {
  const { width, height } = useWindowDimensions();
  const lista = useMemo(
    () =>
      Array.from({ length: piezas }, (_, k) => ({
        x: ((k * 37) % 100) / 100,
        color: COLORES[k % COLORES.length] ?? '#FFFFFF',
        dura: 3200 + (k % 5) * 600,
        espera: (k % 7) * 420,
        ancho: 8 + (k % 3) * 3,
        giro: (k % 2 ? 1 : -1) * (180 + (k % 4) * 90),
        vaiven: 14 + (k % 4) * 6,
      })),
    [piezas],
  );
  if (prefersReducedMotion()) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {lista.map((p, i) => (
        <Pieza key={i} {...p} ancho={p.ancho} izquierda={p.x * width} alto={height} />
      ))}
    </View>
  );
}

function Pieza({ izquierda, alto, color, dura, espera, ancho, giro, vaiven }: { izquierda: number; alto: number; color: string; dura: number; espera: number; ancho: number; giro: number; vaiven: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(espera, withRepeat(withTiming(1, { duration: dura, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(t);
  }, [t, dura, espera]);
  const estilo = useAnimatedStyle(() => ({
    opacity: t.value < 0.05 ? t.value * 20 : t.value > 0.9 ? (1 - t.value) * 10 : 1,
    transform: [
      { translateY: -30 + t.value * (alto + 60) },
      { translateX: Math.sin(t.value * Math.PI * 4) * vaiven },
      { rotate: `${t.value * giro}deg` },
    ],
  }));
  return <Animated.View style={[styles.pieza, { left: izquierda, width: ancho, height: ancho * 1.5, backgroundColor: color }, estilo]} />;
}

const styles = StyleSheet.create({
  pieza: { position: 'absolute', top: 0, borderRadius: 2 },
});
