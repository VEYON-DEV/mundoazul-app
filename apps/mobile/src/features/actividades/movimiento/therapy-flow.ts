import { asksFallRisk, CHAIR_LIMIT, type FallRisk, HOLD, POSES, type SppbTimes } from './sppb';

/*
 * Mi prueba física, paso a paso: equilibrio (tres posturas), 4 metros (hasta dos
 * intentos, vale el mejor), levantarse de la silla (primero una vez, después
 * cinco) y, solo si pueden cambiar la letra, preguntas de caídas y memoria.
 * Lógica pura; la pantalla lleva los tiempos y la letra se guarda solo al
 * confirmarla. El ejemplo muestra una prueba ya hecha y nunca se guarda.
 * Cada resultado recuerda si lo midió la cámara o lo marcó quien acompaña,
 * para decirlo al ver la letra.
 */

export type Step =
  | { kind: 'inicio' }
  | { kind: 'equilibrio'; pose: number }
  | { kind: 'marcha' }
  | { kind: 'silla-una' }
  | { kind: 'silla' }
  | { kind: 'riesgo' }
  | { kind: 'letra' };

export interface Flow {
  step: Step;
  balance: number[];
  /** Intentos de 4 m, en segundos. */
  tries: number[];
  gait: number | null;
  chair: number | null;
  risk: FallRisk | null;
  demo: boolean;
  /** Lo que midió la cámara (lo demás lo marcó quien acompaña): cada postura y la silla. */
  measured: { balance: boolean[]; chair: boolean };
}

export type FlowAction =
  | { type: 'empezar' }
  | { type: 'ejemplo' }
  | { type: 'postura'; seconds: number; measured?: boolean }
  | { type: 'intento'; seconds: number }
  | { type: 'marcha-lista' }
  | { type: 'no-camina' }
  | { type: 'silla-una'; ok: boolean }
  | { type: 'silla'; seconds: number | null; measured?: boolean }
  | { type: 'riesgo'; risk: FallRisk }
  | { type: 'repetir' };

export const MAX_TRIES = 2;
/** Nadie camina 4 m en menos de un segundo: un intento así es un doble toque. */
export const MIN_WALK = 1;

/** Sin cámara: todo lo marcó quien acompaña. */
const BY_HAND: Flow['measured'] = { balance: [], chair: false };

export const START: Flow = { step: { kind: 'inicio' }, balance: [], tries: [], gait: null, chair: null, risk: null, demo: false, measured: BY_HAND };

/** El ejemplo: buen equilibrio, marcha algo lenta (por eso el «+») y silla en 14 s: C+. */
export const EXAMPLE: Flow = { step: { kind: 'letra' }, balance: [HOLD, HOLD, 6.2], tries: [5.6, 5.4], gait: 5.4, chair: 14.1, risk: null, demo: true, measured: BY_HAND };

export const timesOf = (f: Flow): SppbTimes => ({ balance: f.balance, gait: f.gait, chair: f.chair });

/** Después de la silla: las preguntas solo si pueden cambiar la letra. */
const afterChair = (f: Flow): Flow => ({ ...f, step: asksFallRisk(timesOf(f)) ? { kind: 'riesgo' } : { kind: 'letra' } });

const toGait = (f: Flow, gait: number | null): Flow => ({ ...f, gait, step: { kind: 'silla-una' } });

export function flowReducer(f: Flow, a: FlowAction): Flow {
  const s = f.step;
  switch (a.type) {
    case 'empezar':
      return s.kind === 'inicio' ? { ...START, step: { kind: 'equilibrio', pose: 0 } } : f;
    case 'ejemplo':
      return s.kind === 'inicio' ? EXAMPLE : f;
    case 'repetir':
      return START;
    case 'postura': {
      if (s.kind !== 'equilibrio') return f;
      const held = Math.max(0, Math.min(HOLD, a.seconds));
      const balance = [...f.balance.slice(0, s.pose), held];
      const measured = { ...f.measured, balance: [...f.measured.balance.slice(0, s.pose), a.measured === true] };
      // Sin los 10 s en juntos o en medio paso, el equilibrio termina ahí.
      const next = held >= HOLD && s.pose < POSES.length - 1;
      return { ...f, balance, measured, step: next ? { kind: 'equilibrio', pose: s.pose + 1 } : { kind: 'marcha' } };
    }
    case 'intento': {
      if (s.kind !== 'marcha' || !(a.seconds >= MIN_WALK) || f.tries.length >= MAX_TRIES) return f;
      const tries = [...f.tries, a.seconds];
      return tries.length >= MAX_TRIES ? toGait({ ...f, tries }, Math.min(...tries)) : { ...f, tries };
    }
    case 'marcha-lista':
      return s.kind === 'marcha' && f.tries.length > 0 ? toGait(f, Math.min(...f.tries)) : f;
    case 'no-camina':
      return s.kind === 'marcha' ? toGait({ ...f, tries: [] }, null) : f;
    case 'silla-una':
      if (s.kind !== 'silla-una') return f;
      return a.ok ? { ...f, step: { kind: 'silla' } } : afterChair({ ...f, chair: null });
    case 'silla':
      if (s.kind !== 'silla') return f;
      return afterChair({ ...f, chair: a.seconds === null ? null : Math.min(a.seconds, CHAIR_LIMIT + 1), measured: { ...f.measured, chair: a.measured === true && a.seconds !== null } });
    case 'riesgo':
      return s.kind === 'riesgo' ? { ...f, risk: a.risk, step: { kind: 'letra' } } : f;
  }
}
