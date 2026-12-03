import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Anillo, color, fuente, resorte } from '../../../ui/adn';
import { VALLE } from './movement-kit';
import { BREATH_MS } from './routine-model';

/* Medidores de la rutina: en qué ejercicio vas, cuántas veces llevas y la respiración guiada. */

/** Un tramo por ejercicio, bajo el título: los hechos en naranja, el actual en sol. Se lee «Ejercicio 2 de 6». */
export function StepTrack({ total, current, done }: { total: number; current: number; done: number[] }) {
  const at = Math.min(current + 1, total);
  return (
    <View style={styles.track} accessible accessibilityLabel={`Ejercicio ${at} de ${total}`}>
      {Array.from({ length: total }, (_, k) => (
        <Step key={k} state={done.includes(k) ? 'hecho' : k === current ? 'actual' : 'falta'} />
      ))}
    </View>
  );
}

function Step({ state }: { state: 'hecho' | 'actual' | 'falta' }) {
  const grow = useSharedValue(state === 'actual' ? 1 : 0);
  useEffect(() => {
    grow.value = withSpring(state === 'actual' ? 1 : 0, resorte.alegre);
  }, [grow, state]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: 1 + grow.value * 0.4 }] }));
  return <Animated.View style={[styles.step, state === 'hecho' && styles.stepDone, state === 'actual' && styles.stepNow, style]} />;
}

/**
 * El contador del ejercicio, grande en su anillo: las veces que contó la cámara
 * (naranja) o, sin ella, el ritmo de guía (gris y con su nombre debajo: nadie
 * lo vio). El número salta un poquito con cada vez.
 */
function Counter({ n, target, size, guide }: { n: number; target: number; size: number; guide: boolean }) {
  const pop = useSharedValue(1);
  useEffect(() => {
    if (n > 0) pop.value = withSequence(withTiming(1.12, { duration: 110 }), withSpring(1, resorte.presion));
  }, [pop, n]);
  const numStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const tint = guide ? color.tinta2 : VALLE.color;
  return (
    <Anillo valor={target > 0 ? n / target : 0} tinte={tint} pista={guide ? color.niebla : VALLE.suave} tam={size} grosor={Math.round(size * 0.09)}>
      <Animated.Text style={[styles.countNum, { fontSize: Math.round(size * 0.4), lineHeight: Math.round(size * 0.46), color: guide ? color.tinta : VALLE.hondo }, numStyle]}>{n}</Animated.Text>
      <Text style={styles.countOf}>de {target}</Text>
    </Anillo>
  );
}

/** Las veces que contó la cámara. `big`: para leerlo a unos pasos. */
export function RepCount({ reps, target, unit, big = false }: { reps: number; target: number; unit: string; big?: boolean }) {
  return (
    <View style={styles.counter} accessible accessibilityLabel={`${reps} de ${target} ${unit}`}>
      <Counter n={reps} target={target} size={big ? 124 : 116} guide={false} />
      <Text style={styles.counterLabel}>{unit}</Text>
    </View>
  );
}

/** El ritmo que lleva tu personaje sin cámara: no son repeticiones que alguien vio. */
export function GuideCount({ n, target, big = false }: { n: number; target: number; big?: boolean }) {
  return (
    <View style={styles.counter} accessible accessibilityLabel={`Ritmo de guía: ${n} de ${target}`}>
      <Counter n={n} target={target} size={big ? 124 : 116} guide />
      <Text style={styles.counterLabel}>Ritmo de guía</Text>
    </View>
  );
}

/** Círculo que crece al tomar aire y se achica al botarlo (4 s y 4 s). */
export function BreathGuide({ active, size }: { active: boolean; size: number }) {
  const reduce = useReducedMotion();
  const [inhale, setInhale] = useState(true);
  const k = useSharedValue(0);

  useEffect(() => {
    if (!active) return;
    if (!reduce) k.value = withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true);
    const id = setInterval(() => setInhale((v) => !v), BREATH_MS);
    return () => {
      clearInterval(id);
      cancelAnimation(k);
    };
  }, [active, k, reduce]);

  const halo = useAnimatedStyle(() => ({ transform: [{ scale: 0.7 + 0.3 * k.value }], opacity: 0.5 + 0.4 * k.value }));
  return (
    <View style={[styles.breath, { width: size, height: size }]} accessible accessibilityLabel="Respira despacio: toma aire en cuatro segundos y bótalo en cuatro.">
      <Animated.View style={[styles.breathHalo, { width: size, height: size, borderRadius: size / 2 }, halo]} />
      <View style={[styles.breathCore, { width: size * 0.74, height: size * 0.74, borderRadius: size * 0.37 }]}>
        <Text style={styles.breathText}>{inhale ? 'Toma aire' : 'Bota el aire'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', gap: 4, marginTop: 6, height: 10, alignItems: 'center' },
  step: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(14,27,61,0.14)' },
  stepDone: { backgroundColor: VALLE.fuerte },
  stepNow: { backgroundColor: color.sol, borderWidth: 1, borderColor: color.solBorde },
  counter: { alignItems: 'center', gap: 4 },
  countNum: { fontFamily: fuente.titulo, fontVariant: ['tabular-nums'] },
  countOf: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 20, color: color.tinta2, marginTop: -2 },
  counterLabel: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 22, color: color.tinta2, textAlign: 'center' },
  breath: { alignItems: 'center', justifyContent: 'center' },
  breathHalo: { position: 'absolute', backgroundColor: VALLE.borde },
  breathCore: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', padding: 2 },
  breathText: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 21, color: VALLE.hondo, textAlign: 'center' },
});
