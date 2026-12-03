/*
 * Cómo se mueve la cabeza 3D de tu personaje sobre otras apps en cada
 * momento. Es una cabeza rígida (la cara 3D no tiene boca ni párpados que se
 * muevan): asiente, se ladea y gira un poco. Cada momento tiene un tope de
 * cuadros por segundo y de duración; pasado ese rato queda quieta y no se
 * vuelve a dibujar hasta el siguiente cambio. Con las animaciones del sistema
 * apagadas va directo a la pose, en un solo cuadro.
 *
 * Esta tabla viaja dentro del paquete de la cabeza: el dibujante nativo
 * (render3d/HeadMotion.kt) aplica exactamente la misma fórmula.
 */

export const HEAD_PHASES = ['idle', 'listening', 'thinking', 'talking', 'error'] as const;
export type HeadPhase = (typeof HEAD_PHASES)[number];

/** Ángulos en radianes, tiempos en ms, `lift` en metros del personaje. */
export interface PhaseMotion {
  /** Tope de cuadros por segundo mientras se mueve. */
  fps: number;
  /** Cuánto dura el vaivén; después queda en su pose. */
  holdMs: number;
  /** Cuánto tarda en llegar a la pose de este momento. */
  settleMs: number;
  pitch: number;
  yaw: number;
  roll: number;
  pitchAmp: number;
  yawAmp: number;
  rollAmp: number;
  lift: number;
  hz: number;
}

export const MOTION_FLOATS = 12;

export const HEAD_MOTION: Record<HeadPhase, PhaseMotion> = {
  // Quieta, mirando un poco hacia el centro de la pantalla.
  idle: { fps: 30, holdMs: 0, settleMs: 450, pitch: 0, yaw: 0.1, roll: 0, pitchAmp: 0, yawAmp: 0, rollAmp: 0, lift: 0, hz: 0 },
  // Se acerca y ladea la cabeza, atenta; un leve asentir al empezar.
  listening: { fps: 30, holdMs: 1800, settleMs: 300, pitch: 0.07, yaw: 0.15, roll: 0.05, pitchAmp: 0.03, yawAmp: 0, rollAmp: 0.015, lift: 0.006, hz: 0.9 },
  // Mira hacia arriba, ladeada, y se balancea despacio.
  thinking: { fps: 24, holdMs: 6000, settleMs: 500, pitch: -0.09, yaw: -0.06, roll: 0.08, pitchAmp: 0, yawAmp: 0.06, rollAmp: 0.02, lift: 0, hz: 0.3 },
  // Asiente al ritmo del habla; el tope se renueva con cada frase nueva.
  talking: { fps: 30, holdMs: 45_000, settleMs: 250, pitch: 0.02, yaw: 0.12, roll: 0, pitchAmp: 0.05, yawAmp: 0.02, rollAmp: 0.015, lift: 0.01, hz: 2.2 },
  // Un «no» corto con la cabeza y queda quieta.
  error: { fps: 30, holdMs: 800, settleMs: 250, pitch: 0.05, yaw: 0, roll: 0, pitchAmp: 0, yawAmp: 0.12, rollAmp: 0, lift: 0, hz: 3 },
};

/** Giro total máximo de una pose (pitch + yaw + roll): la cabeza se mueve poco, nunca da vueltas. */
export const MAX_SWING = 0.32;

export interface HeadPose {
  pitch: number;
  yaw: number;
  roll: number;
  lift: number;
}

export const REST_POSE: HeadPose = { pitch: 0, yaw: 0, roll: 0, lift: 0 };

/** Hacia dónde mira: 1 hacia la derecha de la pantalla (la cabeza está en el borde izquierdo), -1 hacia la izquierda. */
export type Facing = 1 | -1;

const FADE_IN_MS = 250;
const FADE_OUT_MS = 350;

/** Si todavía hace falta dibujar cuadros `t` ms después de entrar al momento. */
export function animating(m: PhaseMotion, t: number, still: boolean): boolean {
  return !still && m.fps > 0 && t < Math.max(m.settleMs, m.holdMs);
}

/** La pose `t` ms después de entrar al momento, partiendo de donde estaba (`from`). */
export function poseAt(m: PhaseMotion, from: HeadPose, elapsed: number, facing: Facing, still: boolean): HeadPose {
  // El vsync puede llevar una marca de tiempo apenas anterior al cambio de momento.
  const t = Math.max(0, elapsed);
  // Gira hacia el centro y ladea la coronilla hacia el mismo lado.
  const target = { pitch: m.pitch, yaw: m.yaw * facing, roll: -m.roll * facing, lift: 0 };
  if (still) return target;
  const k = m.settleMs > 0 ? easeOutCubic(clamp01(t / m.settleMs)) : 1;
  const pose = {
    pitch: from.pitch + (target.pitch - from.pitch) * k,
    yaw: from.yaw + (target.yaw - from.yaw) * k,
    roll: from.roll + (target.roll - from.roll) * k,
    lift: from.lift * (1 - k),
  };
  if (t >= m.holdMs || m.hz <= 0) return pose;
  const envelope = Math.min(1, t / FADE_IN_MS) * Math.min(1, (m.holdMs - t) / FADE_OUT_MS);
  const w = 2 * Math.PI * m.hz * (t / 1000);
  pose.pitch += m.pitchAmp * Math.sin(w) * envelope;
  pose.yaw += m.yawAmp * Math.sin(w + 1.3) * envelope;
  pose.roll += m.rollAmp * Math.sin(0.5 * w) * envelope;
  pose.lift += m.lift * Math.max(0, Math.sin(w)) * envelope;
  return pose;
}

/** Cuadros que como máximo dibuja un momento completo: el primero, los del movimiento y el último ya quieto. */
export function frameBudget(m: PhaseMotion, still: boolean): number {
  if (still || m.fps <= 0) return 1;
  return Math.ceil((m.fps * Math.max(m.settleMs, m.holdMs)) / 1000) + 2;
}

/** La tabla en el orden fijo del paquete. */
export function motionFloats(): Float32Array {
  const out = new Float32Array(HEAD_PHASES.length * MOTION_FLOATS);
  HEAD_PHASES.forEach((phase, i) => {
    const m = HEAD_MOTION[phase];
    out.set([m.fps, m.holdMs, m.settleMs, m.pitch, m.yaw, m.roll, m.pitchAmp, m.yawAmp, m.rollAmp, m.lift, m.hz, 0], i * MOTION_FLOATS);
  });
  return out;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;
