import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, medida, sombra, tonos, type Tono } from './tokens';
import { entrar } from './movimiento';
import { PanelQueSube } from './PanelQueSube';

/*
 * Fondo de sección (degradado a pantalla completa) y Panel (lámina de color con esquinas grandes
 * que sube sobre la escena). Las tarjetas blancas van encima de cualquiera de los dos.
 */

/** Fondo de color de una sección. `colores` reemplaza al tono (p. ej. el color de una isla). */
export function Fondo({
  tono = 'marca',
  colores,
  children,
  style,
  tapa = false,
}: {
  tono?: Tono;
  colores?: readonly [string, string, ...string[]];
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** En páginas con scroll: el fondo tapa lo que sube bajo la barra de estado y las píldoras de arriba. */
  tapa?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const lista = colores ?? tonos[tono].colores;
  return (
    <View style={[styles.lleno, style]}>
      <LinearGradient colors={lista} style={StyleSheet.absoluteFill} />
      {children}
      {tapa ? <Tapa lista={lista} arriba={insets.top} /> : null}
    </View>
  );
}

/** Borde inferior de las píldoras de `Arriba` (insets + 12 + 56) y donde empieza `Pagina` (insets + 84). */
const BAJO_PILDORAS = 72;
const DESVANECE = 12;

/** Color del degradado `lista` (paradas parejas) a la fracción `t` de su alto. */
function colorEn(lista: readonly string[], t: number): string {
  const tramo = Math.min(lista.length - 2, Math.floor(t * (lista.length - 1)));
  const k = t * (lista.length - 1) - tramo;
  const a = parseInt(lista[tramo]!.slice(1, 7), 16);
  const b = parseInt(lista[tramo + 1]!.slice(1, 7), 16);
  const canal = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k);
  return `#${[16, 8, 0].map((s) => canal(s).toString(16).padStart(2, '0')).join('')}`;
}

/*
 * La tapa de una página con scroll: el mismo degradado del fondo, recortado a la franja de la barra
 * de estado y las píldoras, y un desvanecido corto debajo. Queda bajo `Arriba` (zIndex 10) y sobre
 * el scroll, así lo que sube se esconde detrás del fondo y no detrás de «Volver».
 */
function Tapa({ lista, arriba }: { lista: readonly [string, string, ...string[]]; arriba: number }) {
  const { height } = useWindowDimensions();
  const solido = arriba + BAJO_PILDORAS;
  const borde = colorEn(lista, Math.min(1, solido / height));
  return (
    <View pointerEvents="none" style={[styles.tapa, { height: solido + DESVANECE }]}>
      <View style={{ height: solido, overflow: 'hidden' }}>
        <LinearGradient colors={lista} style={{ height }} />
      </View>
      <LinearGradient colors={[borde, `${borde}00`]} style={{ height: DESVANECE }} />
    </View>
  );
}

/**
 * Lámina que empieza en `desde` (dp desde arriba) y llena hacia abajo, con su propio scroll.
 * `abajo` reserva espacio al final (la barra inferior o un botón fijo).
 */
export function Panel({
  desde,
  fondo,
  colores,
  children,
  abajo = 120,
  scroll = true,
  y,
}: {
  desde: number;
  fondo?: string;
  colores?: readonly [string, string, ...string[]];
  children: ReactNode;
  abajo?: number;
  scroll?: boolean;
  /** Con `y`, la lámina sube al desplazar hasta cubrir la escena (ver `PanelQueSube`). */
  y?: SharedValue<number>;
}) {
  if (y && scroll) {
    return (
      <PanelQueSube y={y} desde={desde} fondo={fondo} colores={colores} abajo={abajo}>
        {children}
      </PanelQueSube>
    );
  }
  return (
    <Animated.View entering={entrar(1)} style={[styles.panel, { top: desde, backgroundColor: fondo ?? color.marca }]}>
      {colores ? <LinearGradient colors={colores} style={StyleSheet.absoluteFill} /> : null}
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.contenido, { paddingBottom: abajo }]} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.contenido, { flex: 1, paddingBottom: abajo }]}>{children}</View>
      )}
    </Animated.View>
  );
}

/** Página con scroll sobre un Fondo (sin escena): deja libre la franja de arriba para Volver y la energía. */
export function Pagina({ children, arriba = 86, abajo = 120 }: { children: ReactNode; arriba?: number; abajo?: number }) {
  return (
    <ScrollView contentContainerStyle={{ paddingTop: arriba, paddingBottom: abajo, paddingHorizontal: medida.margen }} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tapa: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5 },
  lleno: { flex: 1, overflow: 'hidden' },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: medida.radioPanel,
    borderTopRightRadius: medida.radioPanel,
    overflow: 'hidden',
    ...sombra.barra,
  },
  contenido: { paddingTop: 20, paddingHorizontal: medida.margen },
});
