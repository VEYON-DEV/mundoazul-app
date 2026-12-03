import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { entrar } from './movimiento';
import { medida, tonos, type Tono } from './tokens';

/*
 * Pantalla simple del ADN (entrada, registro, formularios): fondo de su sección, lo de arriba
 * (Volver o los pasos), el contenido con scroll y los botones fijos abajo, sobre un degradado
 * del mismo color para que nada se corte.
 */
export function Pantalla({ tono = 'marca', arriba, pie, children, scroll = true }: { tono?: Tono; arriba?: ReactNode; pie?: ReactNode; children: ReactNode; scroll?: boolean }) {
  const insets = useSafeAreaInsets();
  const colores = tonos[tono].colores;
  const fin = colores[colores.length - 1] ?? colores[0];
  return (
    <View style={styles.root}>
      <LinearGradient colors={colores} style={StyleSheet.absoluteFill} />
      <View style={[styles.cuerpo, { paddingTop: insets.top + 12 }]}>
        {arriba ? <View style={styles.arriba}>{arriba}</View> : null}
        {scroll ? (
          <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.contenido, { flex: 1 }]}>{children}</View>
        )}
        {pie ? (
          <View style={[styles.pie, { paddingBottom: insets.bottom + 16 }]}>
            <LinearGradient colors={[`${fin}00`, fin]} locations={[0, 0.45]} style={styles.desvanece} pointerEvents="none" />
            <Animated.View entering={entrar(3)} style={{ gap: 12 }}>
              {pie}
            </Animated.View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  cuerpo: { flex: 1 },
  arriba: { paddingHorizontal: medida.margen, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  contenido: { paddingHorizontal: medida.margen, paddingTop: 8, paddingBottom: 24, gap: 16, flexGrow: 1 },
  pie: { paddingHorizontal: medida.margen, paddingTop: 12 },
  desvanece: { position: 'absolute', left: 0, right: 0, top: -28, bottom: 0 },
});
