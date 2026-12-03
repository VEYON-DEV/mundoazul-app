import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVoice } from '../../lib/voice/context';
import { AvatarHead } from '../AvatarHead';
import { prefersReducedMotion } from '../../lib/feedback';
import { entrar } from './movimiento';
import { color, medida, sombra } from './tokens';

/*
 * La lámina que sube: empieza en `desde`, sobre la escena, y al desplazar sube con el dedo hasta
 * ocupar toda la pantalla. Entre medio se engancha arriba o abajo (nunca queda a medias). Al llegar
 * arriba, tu personaje de cuerpo entero se vuelve una cabecita en una barra del color de la lámina;
 * «Volver» y la energía (`Arriba`, zIndex 10) quedan siempre encima.
 *
 * `y` lleva lo desplazado (dp): la escena (`Cabecera`) y lo que flota sobre ella (`SobreEscena`)
 * lo leen para alejarse y desvanecerse.
 */

/** Alto de la barra de arriba sin contar la barra de estado: las píldoras (12 + 56) y aire. */
const BARRA = 80;
/** En cuánto recorrido final aparece la cabecita. */
const APARECE = 44;
const DESVANECE = 12;

export function PanelQueSube({
  y,
  desde,
  fondo,
  colores,
  abajo,
  children,
}: {
  y: SharedValue<number>;
  desde: number;
  fondo?: string;
  colores?: readonly [string, string, ...string[]];
  abajo: number;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { avatar } = useVoice();
  const reducir = prefersReducedMotion();
  const barra = insets.top + BARRA;
  // Lo que sube la lámina hasta quedar bajo la barra: de ahí en adelante se desplaza su contenido.
  const recorrido = Math.max(0, desde - barra);
  const tono = colores?.[0] ?? fondo ?? color.marca;

  const alDesplazar = useAnimatedScrollHandler((e) => {
    y.value = Math.max(0, e.contentOffset.y);
  });
  const barraEstilo = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [recorrido - APARECE, recorrido], [0, 1], Extrapolation.CLAMP),
  }));
  const cabezaEstilo = useAnimatedStyle(() =>
    reducir
      ? {}
      : {
          transform: [
            { translateY: interpolate(y.value, [recorrido - APARECE, recorrido], [14, 0], Extrapolation.CLAMP) },
            { scale: interpolate(y.value, [recorrido - APARECE, recorrido], [0.6, 1], Extrapolation.CLAMP) },
          ],
        },
  );

  return (
    <>
      {/* Debajo de la lámina y sobre la escena: al llegar arriba, sus esquinas redondeadas muestran el
          color de la barra y no la escena de atrás (que asomaba en verde). Aparece junto con la barra. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.barra, { height: barra + medida.radioPanel + 4, backgroundColor: tono }, barraEstilo]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <Animated.ScrollView
        style={styles.scroll}
        onScroll={alDesplazar}
        scrollEventThrottle={16}
        snapToOffsets={recorrido > 0 ? [0, recorrido] : undefined}
        snapToEnd={false}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: desde }}
      >
        <Animated.View entering={entrar(1)} style={[styles.hoja, { minHeight: height - barra, backgroundColor: fondo ?? color.marca }]}>
          {colores ? <LinearGradient colors={colores} style={StyleSheet.absoluteFill} /> : null}
          {/* La agarradera: dice sin palabras que la lámina se puede subir. */}
          <View style={styles.agarradera} />
          <View style={[styles.contenido, { paddingBottom: abajo }]}>{children}</View>
        </Animated.View>
      </Animated.ScrollView>

      <Animated.View pointerEvents="none" style={[styles.barra, { height: barra + DESVANECE }, barraEstilo]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ height: barra, backgroundColor: tono }} />
        <LinearGradient colors={[tono, `${tono}00`]} style={{ height: DESVANECE }} />
        <Animated.View style={[styles.cabeza, { top: insets.top + 12 }, cabezaEstilo]}>
          <AvatarHead config={avatar ?? DEFAULT_AVATAR} size={50} ring="transparent" />
        </Animated.View>
      </Animated.View>
    </>
  );
}

/** Lo que flota sobre la escena (globo, título): sube un poco y se desvanece cuando la lámina sube. */
export function SobreEscena({ y, style, children }: { y: SharedValue<number>; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const estilo = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, 120], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: -y.value * 0.5 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[style, estilo]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Sin zIndex: en Android se escaparía de la pantalla y taparía la barra inferior que la acompaña
  // (la Isla la dibuja como hermana). Lo que flota en la escena ya se desvaneció cuando la lámina
  // llega a su altura, y «Volver» y la energía (zIndex 10) quedan encima.
  scroll: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  hoja: {
    borderTopLeftRadius: medida.radioPanel,
    borderTopRightRadius: medida.radioPanel,
    overflow: 'hidden',
    ...sombra.barra,
  },
  agarradera: { alignSelf: 'center', width: 48, height: 5, borderRadius: 3, marginTop: 10, backgroundColor: 'rgba(255,255,255,0.6)' },
  contenido: { paddingTop: 12, paddingHorizontal: medida.margen },
  barra: { position: 'absolute', top: 0, left: 0, right: 0 },
  cabeza: {
    position: 'absolute',
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...sombra.suave,
  },
});
