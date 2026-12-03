import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { prefersReducedMotion } from '../../lib/feedback';
import { color, fuente } from './tokens';

/*
 * Anillo de progreso (esferas, temporizadores, misiones): se llena con una animación suave al
 * aparecer o cambiar. En el centro va un texto o lo que se pase como hijo.
 */

const CirculoAnimado = Animated.createAnimatedComponent(Circle);

export function Anillo({
  valor,
  tinte,
  tam = 74,
  grosor = 9,
  pista = color.niebla,
  texto,
  tintaTexto = color.tinta,
  children,
  etiqueta,
}: {
  /** 0..1 */
  valor: number;
  tinte: string;
  tam?: number;
  grosor?: number;
  pista?: string;
  texto?: string;
  tintaTexto?: string;
  children?: ReactNode;
  etiqueta?: string;
}) {
  const r = (tam - grosor) / 2;
  const largo = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    const v = Math.max(0, Math.min(1, valor));
    p.value = prefersReducedMotion() ? v : withTiming(v, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [valor, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: largo * (1 - p.value) }));
  return (
    <View style={{ width: tam, height: tam }} accessible accessibilityLabel={etiqueta ?? texto}>
      <Svg width={tam} height={tam} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={tam / 2} cy={tam / 2} r={r} stroke={pista} strokeWidth={grosor} fill="none" />
        <CirculoAnimado
          cx={tam / 2}
          cy={tam / 2}
          r={r}
          stroke={tinte}
          strokeWidth={grosor}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${largo} ${largo}`}
          animatedProps={props}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centro]}>
        {children ?? (texto ? <Text style={[styles.texto, { color: tintaTexto, fontSize: Math.max(16, tam * 0.24) }]}>{texto}</Text> : null)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
  texto: { fontFamily: fuente.titulo },
});
