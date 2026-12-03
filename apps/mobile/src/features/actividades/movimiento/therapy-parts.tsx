import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { color, fuente, medida } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import { VALLE } from './movement-kit';

/*
 * Piezas de Mi prueba física: el cronómetro, el anillo que se llena y los puntos
 * de cada prueba al ver la letra (con quién lo midió: la cámara o quien
 * acompaña).
 */

/** Tiempo en pantalla, cortado como un cronómetro: «5,4 s» mientras corre y «5,43 s» al anotarlo (los puntos van por centésimas). */
export const secondsText = (s: number, digits: 1 | 2 = 1) => {
  const f = 10 ** digits;
  return `${(Math.floor(Math.round(s * f * 10) / 10) / f).toFixed(digits).replace('.', ',')} s`;
};

/** Segundos desde `since` (ms de Date.now), al ritmo de un cronómetro; 0 si no corre. */
export function useElapsed(since: number | null, running = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null || !running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [since, running]);
  return since === null ? 0 : Math.max(0, (now - since) / 1000);
}

/** Cronómetro de pared (sigue aunque la pantalla se apague un momento). */
export function useStopwatch() {
  const started = useRef<number | null>(null);
  const [now, setNow] = useState(0);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);
  const start = useCallback(() => {
    started.current = Date.now();
    setNow(started.current);
    setRunning(true);
  }, []);
  /** Detiene y devuelve los segundos. */
  const stop = useCallback(() => {
    const s = started.current === null ? 0 : (Date.now() - started.current) / 1000;
    started.current = null;
    setRunning(false);
    return s;
  }, []);
  const elapsed = running && started.current !== null ? Math.max(0, (now - started.current) / 1000) : 0;
  return { running, elapsed, start, stop };
}

/** En qué prueba vas: 0 equilibrio, 1 los 4 metros, 2 la silla y 3 las tres hechas. */
export type Stage = 0 | 1 | 2 | 3;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Anillo que se llena de 0 a 1, con lo que va en el centro. */
export function Ring({ size, progress, done, children, stroke = 12 }: { size: number; progress: number; done?: boolean; children: ReactNode; stroke?: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(progress);
  const r = (size - stroke) / 2, len = 2 * Math.PI * r, mid = size / 2;
  useEffect(() => {
    p.value = reduce ? progress : withTiming(Math.min(1, progress), { duration: 140, easing: Easing.linear });
  }, [p, progress, reduce]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - p.value), strokeOpacity: p.value > 0.003 ? 1 : 0 }));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={mid} cy={mid} r={r} stroke={VALLE.suave} strokeWidth={stroke} fill="#FFFFFF" />
        <AnimatedCircle
          cx={mid}
          cy={mid}
          r={r}
          stroke={done ? color.ok : VALLE.color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${len} ${len}`}
          animatedProps={arc}
          transform={`rotate(-90 ${mid} ${mid})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

/**
 * Quién lo midió: la cámara, o quien acompaña con su toque. Se dice tal cual al
 * ver la letra. `mark`: solo el ícono, para las filas de puntos (la leyenda va
 * una vez debajo).
 */
export function MeasuredTag({ measured, mark = false }: { measured: boolean; mark?: boolean }) {
  return (
    <View
      style={[styles.tag, mark && styles.tagMark, measured ? styles.tagCamera : styles.tagHand]}
      accessible
      accessibilityLabel={measured ? 'Lo midió la cámara' : 'Lo marcaste tú'}
    >
      <Icon name={measured ? 'camara' : 'mano'} size={22} color={measured ? '#FFFFFF' : VALLE.hondo} />
      {mark ? null : (
        <Text style={[styles.tagText, measured && styles.tagTextCamera]} maxFontSizeMultiplier={1.2}>
          {measured ? 'medido' : 'a mano'}
        </Text>
      )}
    </View>
  );
}

/** La leyenda de las marcas de Points, en una línea. */
export function MeasuredLegend() {
  return (
    <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <MeasuredTag measured />
      <MeasuredTag measured={false} />
    </View>
  );
}

/** Los puntos de cada prueba (de 4), uno tras otro, con su tiempo y quién lo midió. */
export function Points({ rows }: { rows: readonly { label: string; points: number; note?: string; measured?: boolean }[] }) {
  // Anchos fijos (crecen con la letra): las barras quedan alineadas y, si no caben, bajan igual en todas las filas.
  const scale = Math.min(1.3, useWindowDimensions().fontScale);
  return (
    <View style={styles.points}>
      {rows.map((row, i) => (
        <Animated.View
          key={row.label}
          entering={FadeInDown.delay(250 + i * 220).springify().damping(14)}
          style={styles.pointRow}
          accessible
          accessibilityLabel={`${row.label}: ${row.points} de 4${row.note ? `, ${row.note}` : ''}${row.measured === undefined ? '' : row.measured ? ', lo midió la cámara' : ', lo marcaste tú'}`}
        >
          <Text style={[styles.pointLabel, { width: 92 * scale }]} maxFontSizeMultiplier={1.3}>
            {row.label}
          </Text>
          <View style={styles.bars}>
            {[0, 1, 2, 3].map((n) => (
              <View key={n} style={[styles.bar, n < row.points && styles.barOn]} />
            ))}
          </View>
          <View style={styles.pointEnd}>
            {row.note ? (
              <Text style={styles.pointNote} maxFontSizeMultiplier={1.3}>
                {row.note}
              </Text>
            ) : null}
            {row.measured === undefined ? null : <MeasuredTag measured={row.measured} mark />}
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  tag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 10, paddingVertical: 2, borderRadius: medida.pildora },
  tagMark: { width: 34, height: 34, minHeight: 34, paddingHorizontal: 0, paddingVertical: 0, justifyContent: 'center' },
  tagCamera: { backgroundColor: VALLE.fuerte },
  tagHand: { backgroundColor: VALLE.suave },
  tagText: { fontFamily: fuente.titulo, fontSize: 16, lineHeight: 20, color: VALLE.hondo },
  tagTextCamera: { color: '#FFFFFF' },
  points: { alignSelf: 'stretch', gap: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pointRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2, minHeight: 52, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18, backgroundColor: color.niebla },
  pointLabel: { fontFamily: fuente.fuerte, fontSize: 18, color: color.tinta },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { width: 16, height: 16, borderRadius: 5, backgroundColor: color.linea },
  barOn: { backgroundColor: VALLE.fuerte },
  pointEnd: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  pointNote: { fontFamily: fuente.texto, fontSize: 18, color: color.tinta2 },
});
