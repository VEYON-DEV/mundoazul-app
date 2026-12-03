import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { color, fuente, sombra } from '../../../ui/adn';
import type { StagePoint } from './ExerciseStage';

/** Margen con los bordes de la pantalla. */
const EDGE = 12;
/** Ancho máximo del globo: líneas cortas se leen mejor. */
const MAX_W = 340;
/** Alto de la colita que apunta a la cabeza. */
const TAIL = 10;
/** Alto de una línea del globo y su relleno arriba y abajo (con letra normal). */
const LINE = 25;
const PAD_Y = 12;
/** El globo nunca pasa de tres renglones: tu personaje, que enseña, no queda tapado. */
const MAX_LINES = 3;
/** Hasta cuántas letras lo dicho entra tal cual en esos tres renglones. */
const BRIEF = 90;

/**
 * Lo que va en el globo: lo dicho, si es corto; si no, su primera frase y la
 * pregunta del final («¿Todo listo para empezar? Di sí o no.»). Lo demás ya
 * está en la placa de abajo; `rest` es lo que quedó fuera del globo.
 */
export function brief(text: string): { head: string; rest: string } {
  if (text.length <= BRIEF) return { head: text, rest: '' };
  const parts = text.replace(/([.!?…])\s+/g, '$1\n').split('\n');
  let ask = -1;
  parts.forEach((part, k) => {
    if (k > 0 && part.startsWith('¿')) ask = k;
  });
  const head = ask > 0 ? [parts[0], ...parts.slice(ask)] : [parts[0]];
  const rest = parts.slice(1, ask > 0 ? ask : undefined);
  return { head: head.join(' '), rest: rest.join(' ') };
}

/**
 * Lo que hay que dejar libre sobre la cabeza para el globo: lo que mide de verdad,
 * pero nunca menos de dos líneas, así el encuadre no se mueve con cada número.
 */
export function lineRoom(measured: number, fontScale: number): number {
  return Math.max(measured, 2 * LINE * fontScale + 2 * PAD_Y) + TAIL + 6;
}

/**
 * Lo que dice tu personaje, en un globo justo encima de su cabeza en el
 * escenario 3D. Es texto de verdad (se agranda con la letra del sistema y lo
 * lee el lector de pantalla), puesto donde el escenario dice que está la
 * cabeza. Nunca sale de la franja libre: si no cabe arriba, baja hasta el borde.
 */
export function SpatialLine({
  text,
  anchor,
  top,
  right,
  width,
  onHeight,
}: {
  text: string;
  anchor: SharedValue<StagePoint>;
  top: number;
  right: number;
  width: number;
  /** Lo que mide el globo, para dejarle su lugar sobre la cabeza. */
  onHeight: (h: number) => void;
}) {
  const reduce = useReducedMotion();
  const box = useSharedValue({ w: 0, h: 0 });
  const maxW = Math.min(MAX_W, width - right - EDGE * 2);
  const room = { top: top + 4, left: EDGE, right: width - right - EDGE };

  const place = useAnimatedStyle(() => {
    const { x, y } = placement(anchor.value, box.value, room);
    return { opacity: box.value.w ? 1 : 0, transform: [{ translateX: x }, { translateY: y }] };
  });
  const tail = useAnimatedStyle(() => {
    const a = anchor.value;
    const { w, h } = box.value;
    const { x, y } = placement(a, box.value, room);
    // Solo apunta a la cabeza si el globo quedó encima de ella.
    return { opacity: a.y - (y + h) > 2 ? 1 : 0, left: Math.min(Math.max(a.x - x - 8, 18), w - 34) };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { maxWidth: maxW }, place]}>
      <View
        style={styles.bubble}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          box.value = { w, h };
          onHeight(h);
        }}
      >
        <Animated.View key={text} entering={reduce ? undefined : FadeIn.duration(220)}>
          {/* El lector de pantalla lee lo dicho entero, aunque el globo muestre lo corto. */}
          <Text style={styles.text} numberOfLines={MAX_LINES} accessibilityLabel={text} accessibilityLiveRegion="polite">
            {brief(text).head}
          </Text>
        </Animated.View>
      </View>
      <Animated.View style={[styles.tail, tail]} />
    </Animated.View>
  );
}

/** Centrado sobre la cabeza, sin salir por los costados ni subir sobre los controles. */
function placement(a: StagePoint, box: { w: number; h: number }, room: { top: number; left: number; right: number }) {
  'worklet';
  return {
    x: Math.min(Math.max(a.x - box.w / 2, room.left), room.right - box.w),
    y: Math.max(a.y - box.h - TAIL, room.top),
  };
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0 },
  // El globo del ADN: blanco, redondo y con el canto apenas marcado.
  bubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: PAD_Y,
    borderBottomWidth: 4,
    borderBottomColor: 'rgba(14,27,61,0.08)',
    ...sombra.suave,
  },
  text: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: LINE, color: color.tinta },
  tail: { position: 'absolute', bottom: -7, width: 16, height: 16, borderRadius: 3, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
});
