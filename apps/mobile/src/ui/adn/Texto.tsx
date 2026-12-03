import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { entrar } from './movimiento';
import { color, letra } from './tokens';

/*
 * Textos del ADN: un título grande por pantalla, secciones cortas y texto ≥ 18 dp.
 * El color se hereda de la sección (blanco sobre fondos oscuros, tinta sobre claros).
 */

export function Titulo({ children, sub, tinta = color.tinta, enorme, style, orden = 0, sombra }: {
  children: ReactNode;
  sub?: string;
  tinta?: string;
  enorme?: boolean;
  style?: StyleProp<TextStyle>;
  orden?: number;
  /** Sombra suave para leer sobre una escena 3D. */
  sombra?: boolean;
}) {
  return (
    <Animated.View entering={entrar(orden)}>
      <Text accessibilityRole="header" style={[enorme ? letra.enorme : letra.titulo, { color: tinta }, sombra && styles.sombra, style]}>
        {children}
      </Text>
      {sub ? <Text style={[letra.texto, styles.sub, { color: tinta }, sombra && styles.sombra]}>{sub}</Text> : null}
    </Animated.View>
  );
}

export function Seccion({ children, extra, tinta = color.tinta }: { children: ReactNode; extra?: string; tinta?: string }) {
  return (
    <View style={styles.seccion}>
      <Text accessibilityRole="header" style={[letra.seccion, { color: tinta, flexShrink: 1 }]}>
        {children}
      </Text>
      {extra ? <Text style={[letra.suave, { color: tinta, opacity: 0.8 }]}>{extra}</Text> : null}
    </View>
  );
}

export function Parrafo({ children, tinta = color.tinta, style }: { children: ReactNode; tinta?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[letra.texto, { color: tinta }, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  sub: { marginTop: 6, opacity: 0.9 },
  seccion: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginTop: 24, marginBottom: 10, marginHorizontal: 4 },
  sombra: { textShadowColor: 'rgba(10,28,68,0.4)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 2 } },
});
