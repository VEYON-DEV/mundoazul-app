import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';
import { type PoseEvent, SmartCamera } from '../../../../modules/smart-camera';
import { colors, fonts, radius, shadow } from '../../../theme';
import { Icon } from '../../../ui/icons';
import type { ExerciseMove } from '../../../world/person-anim';
import { type Frame, missing, type Missing, P, type Point, RepCounter, RULES, toFrame } from './pose';
import { PoseSmoother, Presence } from './pose-filters';

/*
 * Tu lado del dúo: la cámara frontal (como un espejo) con tu esqueleto dibujado
 * encima y las repeticiones contadas por tus movimientos. Solo cuenta mientras
 * practicas: en una pausa o mientras conversas el conteo se guarda y, al
 * volver, hay que partir otra vez desde abajo. Se mira de lejos (el celular
 * queda a unos pasos), así que no hay letreros encima de la imagen: el borde
 * se pone verde con una marca cuando ve lo necesario. Si falta algo, muestra
 * qué acomodar sin pedir un toque. Todo pasa en el celular:
 * no se guarda ni se envía nada.
 */

const BONES: readonly (readonly [number, number])[] = [
  [P.shoulderL, P.shoulderR],
  [P.shoulderL, P.elbowL],
  [P.elbowL, P.wristL],
  [P.shoulderR, P.elbowR],
  [P.elbowR, P.wristR],
  [P.shoulderL, P.hipL],
  [P.shoulderR, P.hipR],
  [P.hipL, P.hipR],
  [P.hipL, P.kneeL],
  [P.kneeL, P.ankleL],
  [P.hipR, P.kneeR],
  [P.kneeR, P.ankleR],
];

/** Qué acomodar, en pocas palabras (se lee de lejos o lo dice el lector de pantalla). */
const TIP: Record<Missing | 'luz', string> = {
  todo: 'No te veo',
  piernas: 'Aléjate un poco',
  cabeza: 'Que se vea tu cabeza',
  manos: 'Que se vean tus manos',
  luz: 'Falta luz',
};
/** Brillo promedio bajo el que la cámara casi no distingue el cuerpo. */
const DARK = 0.12;

interface Props {
  /** El ejercicio de ahora: con su regla se cuentan las repeticiones. */
  exercise: ExerciseMove;
  /** Lo que tiene que verse para decir que te ve; null: solo espejo (lo que la cámara no cuenta). */
  needs: readonly number[] | null;
  /** La cámara cuenta este ejercicio (también durante su pausa, sin perder lo contado). */
  counting: boolean;
  /** Se está practicando: solo entonces se cuentan los movimientos. */
  active: boolean;
  /** Nivel y ejercicio (no la etapa): al cambiar, el conteo vuelve a cero. */
  exerciseKey: string;
  /** Cada repetición completa que hiciste (1, 2, 3…). */
  onRep: (n: number) => void;
  /** Te ve (con calma, sin parpadeo), no te ve, o null mientras no se sabe. */
  onSeen?: (seen: boolean | null) => void;
  /** La cámara no se pudo usar (no hay, está ocupada…). */
  onUnavailable: () => void;
  /** Cada cuadro ya suavizado (`t` en ms), para medir lo que no son repeticiones (p. ej. Mi prueba física). */
  onFrame?: (frame: Frame, t: number) => void;
  color: string;
}

export function PoseDuet({ exercise, needs, counting, active, exerciseKey, onRep, onSeen, onUnavailable, onFrame, color }: Props) {
  const focused = useIsFocused();
  const rule = RULES[exercise];
  const counter = useMemo(() => (counting && rule ? new RepCounter(rule) : null), [counting, rule, exerciseKey]);
  const smoother = useMemo(() => new PoseSmoother(), []);
  // Lo que se pide ver cambia con el ejercicio: «Te veo» se decide de nuevo.
  const presence = useMemo(() => new Presence(), [needs]);
  const meter = useMemo(() => createPoseMeter(exercise), [exercise]);
  const reps = useRef(0);
  const [pose, setPose] = useState<{ frame: Frame; width: number; height: number } | null>(null);
  const [seen, setSeen] = useState<boolean | null>(null);
  const [tip, setTip] = useState<Missing | 'luz' | null>(null);
  const [size, setSize] = useState({ w: 1, h: 1 });

  useEffect(() => {
    reps.current = 0;
  }, [counter]);
  useEffect(() => {
    if (!active) counter?.suspend();
  }, [active, counter]);
  useEffect(() => {
    setSeen(null);
  }, [presence]);
  useEffect(() => {
    onSeen?.(seen);
  }, [seen, onSeen]);
  const handlePose = ({ nativeEvent }: { nativeEvent: PoseEvent }) => {
    const t = Date.now();
    const frame = smoother.push(toFrame(nativeEvent.landmarks, nativeEvent), t);
    setPose({ frame, width: nativeEvent.width, height: nativeEvent.height });
    const gap = needs ? missing(frame, needs) : null;
    const now = needs ? presence.push(gap === null, t) : null;
    setSeen(now);
    if (gap !== null) setTip(nativeEvent.light < DARK ? 'luz' : gap);
    if (counter && active) {
      const state = counter.push(frame, t);
      if (state.reps > reps.current) {
        reps.current = state.reps;
        onRep(state.reps);
      }
    }
    meter(t, nativeEvent.landmarks.length > 0, gap === null, presence, counter);
    onFrame?.(frame, t);
  };

  if (!SmartCamera) return null;
  const warn = seen === false && tip !== null;
  return (
    <View style={styles.box} onLayout={(e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <SmartCamera active={focused} detect="pose" style={StyleSheet.absoluteFill} onPose={handlePose} onCameraError={onUnavailable} />
      {pose ? <Skeleton pose={pose} view={size} color={color} /> : null}
      <View pointerEvents="none" style={[styles.edge, seen === true && styles.edgeSeen, warn && styles.edgeWarn]} />
      {seen === true ? (
        <View style={[styles.mark, styles.markSeen]} accessible accessibilityLabel="Te veo" accessibilityLiveRegion="polite">
          <Icon name="check" size={30} color={colors.paper} />
        </View>
      ) : warn ? (
        <View style={[styles.mark, styles.markWarn, shadow.soft]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.bang}>!</Text>
        </View>
      ) : null}
      {warn ? (
        <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(160)} style={styles.tip} pointerEvents="none" accessibilityLiveRegion="polite">
          <Text style={styles.tipText}>{TIP[tip]}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * Tu esqueleto encima de la cámara, ya suavizado (la vista recorta la imagen al
 * centro, como FILL_CENTER). En el cuadro de toFrame, x e y van en altos del cuadro.
 */
function Skeleton({ pose, view, color }: { pose: { frame: Frame; width: number; height: number }; view: { w: number; h: number }; color: string }) {
  const { frame, width, height } = pose;
  const scale = Math.max(view.w / width, view.h / height);
  const dx = (view.w - width * scale) / 2;
  const dy = (view.h - height * scale) / 2;
  const at = (p: Point) => ({ x: p.x * height * scale + dx, y: p.y * height * scale + dy });
  const ok = (p: Point | undefined): p is Point => p !== undefined && p.v > 0.5;

  return (
    <Svg width={view.w} height={view.h} style={StyleSheet.absoluteFill} pointerEvents="none">
      {BONES.map(([a, b]) => {
        const pa = frame.get(a);
        const pb = frame.get(b);
        if (!ok(pa) || !ok(pb)) return null;
        const A = at(pa);
        const B = at(pb);
        return <Line key={`${a}-${b}`} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={color} strokeWidth={5} strokeLinecap="round" opacity={0.85} />;
      })}
      {[...frame.values()].filter((p) => ok(p) && p.type >= P.shoulderL).map((p) => {
        const A = at(p);
        return <Circle key={p.type} cx={A.x} cy={A.y} r={5} fill={colors.paper} stroke={color} strokeWidth={2} />;
      })}
    </Svg>
  );
}

/**
 * Solo en desarrollo: cada 10 s escribe en el log cuántos cuadros llegan, cuántos
 * vienen sin pose o sin lo necesario, y los contadores de parpadeo de «Te veo»,
 * huecos salvados y subidas perdidas, para medir los cambios en el celular.
 */
function createPoseMeter(name: string) {
  let since = 0;
  let frames = 0;
  let empty = 0;
  let unseen = 0;
  const pct = (n: number) => `${Math.round((n * 100) / Math.max(1, frames))}%`;
  return (t: number, landmarks: boolean, ok: boolean, presence: Presence, counter: RepCounter | null) => {
    if (!__DEV__) return;
    since ||= t;
    frames += 1;
    if (!landmarks) empty += 1;
    if (!ok) unseen += 1;
    if (t - since < 10_000) return;
    console.log(
      `[pose] ${name}: ${((frames * 1000) / (t - since)).toFixed(1)} cuadros/s · sin pose ${pct(empty)} · sin verte ${pct(unseen)} · ` +
        `parpadeos ${presence.flips} · huecos salvados ${counter?.bridged ?? 0} · subidas perdidas ${counter?.dropped ?? 0}`,
    );
    since = t;
    frames = empty = unseen = 0;
  };
}

/** Lado de la marca de la esquina: se ve de lejos y se toca con un dedo. */
const MARK = 56;

const styles = StyleSheet.create({
  box: { flex: 1, borderRadius: 26, overflow: 'hidden', backgroundColor: '#1F2937' },
  // El borde dice de lejos si te ve: verde sí, ámbar falta algo.
  edge: { ...StyleSheet.absoluteFill, borderRadius: 26, borderWidth: 4, borderColor: 'rgba(255,255,255,0.7)' },
  edgeSeen: { borderWidth: 6, borderColor: colors.okBright },
  edgeWarn: { borderWidth: 6, borderColor: colors.sol },
  mark: { position: 'absolute', top: 10, right: 10, width: MARK, height: MARK, borderRadius: MARK / 2, alignItems: 'center', justifyContent: 'center' },
  markSeen: { backgroundColor: colors.ok },
  markWarn: { backgroundColor: colors.sol, borderWidth: 3, borderColor: colors.paper },
  bang: { fontFamily: fonts.display, fontSize: 36, lineHeight: 42, color: colors.ink },
  tip: { position: 'absolute', top: 10 + MARK + 8, right: 10, left: 10, alignItems: 'flex-end' },
  tipText: { overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.95)', fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, color: colors.ink, textAlign: 'right' },
});
