import { type Activity as Move, type ExerciseMove, GAIT_STRIDE, postureOf } from '../../../world/person-anim';
import type { StageScene } from './ExerciseStage';
import { RULES } from './pose';
import { type Wheel, WHEELS, wheelRoutines } from './wheel-routines';

/** Las tres formas de siempre, o la rueda (A a D) que te dio tu doctora. */
export type Level = Form | Wheel;
/** Las tres formas de siempre: sin series ni letra. */
export type Form = 'sentado' | 'de-pie' | 'torso';
export const isWheel = (level: Level): level is Wheel => (WHEELS as readonly string[]).includes(level);

export interface Exercise {
  move: ExerciseMove;
  title: string;
  /** Instrucción principal: corta y en grande. */
  how: string;
  /** Consejo de técnica o seguridad. */
  tip: string;
  reps: number;
  /** Qué se cuenta: "veces", "pasos", "respiraciones". */
  unit: string;
  /** Cámara: 0 de frente; cerca de 1, de costado (para ver los movimientos hacia adelante). */
  view: number;
  /** Lo que dice tu personaje al terminar cada repetición (por defecto, el número). */
  cue?: (rep: number) => string | null;
  /** Lo que dice al completar todas (por defecto, "¡Diez! Muy bien."). */
  last?: string;
  /** En las ruedas: esta es la serie n de of del mismo ejercicio. */
  serie?: { n: number; of: number };
  /** Segundos de descanso después de esta serie, antes de la siguiente (sin él, REST_S). */
  rest?: number;
}

const MARCHA: Exercise = {
  move: 'seatedMarch',
  title: 'Marcha sentado',
  how: 'Levanta una rodilla y luego la otra, como si caminaras. Mueve los brazos.',
  tip: 'Es el calentamiento: a tu ritmo, sin apurarte.',
  reps: 24,
  unit: 'pasos',
  view: 0.6,
  cue: (n) => (n === 8 ? '¡Eso es! Sigue marchando.' : n === 16 ? 'Muy bien. Ya casi calentamos.' : null),
  last: '¡Listo! Ya calentaste.',
};

const BRAZOS: Exercise = {
  move: 'armRaise',
  title: 'Brazos arriba',
  how: 'Sube los dos brazos por delante hasta arriba, despacio, y bájalos.',
  tip: 'Si te molesta el hombro, súbelos solo hasta donde puedas.',
  reps: 10,
  unit: 'veces',
  view: 0.75,
};

const RODILLA: Exercise = {
  move: 'kneeExtension',
  title: 'Estira la rodilla',
  how: 'Estira una pierna hasta dejarla recta, sostén un momento y bájala. Luego la otra.',
  tip: 'Siéntate derecho y no aguantes la respiración.',
  reps: 10,
  unit: 'veces',
  view: 1.0,
};

const LEVANTARSE: Exercise = {
  move: 'sitToStand',
  title: 'Sentarse y pararse',
  how: 'Inclínate un poco hacia adelante y párate. Luego siéntate despacio.',
  tip: 'Si lo necesitas, ayúdate con las manos en la silla.',
  reps: 8,
  unit: 'veces',
  view: 0.95,
};

const RODILLAS_AFUERA: Exercise = {
  move: 'seatedHipAbduction',
  title: 'Abre las rodillas',
  how: 'Separa las rodillas hacia los costados y vuelve a juntarlas.',
  tip: 'Hazlo lento, sin rebotar.',
  reps: 10,
  unit: 'veces',
  view: 0.15,
};

const PIERNA_COSTADO: Exercise = {
  move: 'sideLegRaise',
  title: 'Pierna al costado',
  how: 'Agarrado de la silla, lleva una pierna hacia el costado y bájala. Luego la otra.',
  tip: 'El cuerpo derecho y la punta del pie mirando al frente.',
  reps: 10,
  unit: 'veces',
  view: 0.25,
};

/** Flexión plantar de pie, agarrado de la silla: se sostiene arriba unos segundos. */
const TALONES: Exercise = {
  move: 'heelRaise',
  title: 'Ponte de puntas',
  how: 'Agarrado de la silla, sube despacio en la punta de los pies. Quédate arriba tres segundos y baja despacio.',
  tip: 'Sube solo lo que puedas y no sueltes la silla.',
  reps: 10,
  unit: 'veces',
  view: 0.8,
};

/** Equilibrio con apoyo: un pie delante del otro, agarrado de la silla. */
const PIES_EN_LINEA: Exercise = {
  move: 'tandemStand',
  title: 'Pies en línea',
  how: 'Agarrado de la silla, pon un pie justo delante del otro, como en una línea. Quédate así unos diez segundos y vuelve a separarlos.',
  tip: 'Mira al frente y no sueltes la silla. Cada vez cambia el pie de adelante.',
  reps: 4,
  unit: 'veces',
  view: 0.7,
  cue: (n) => (n < 4 ? 'Bien. Ahora cambia de pie.' : null),
};

/** Flexibilidad al final, con el cuerpo ya caliente: se sostiene, nunca rebota ni duele. */
const ESTIRAR_BRAZOS: Exercise = {
  move: 'armStretch',
  title: 'Estira los brazos',
  how: 'Sube los dos brazos por encima de la cabeza, como para alcanzar el techo. Quédate así unos diez segundos y bájalos despacio.',
  tip: 'Sube solo hasta donde te sea cómodo, sin dolor, y sigue respirando normal.',
  reps: 3,
  unit: 'veces',
  view: 0.2,
  cue: (n) => (n < 3 ? 'Bien. Otra vez, despacio.' : null),
};

/** Sentado, sin cruzar las piernas; con prótesis de cadera no se inclina (no pasa de 90°). */
const ESTIRAR_PIERNAS: Exercise = {
  move: 'legStretch',
  title: 'Estira las piernas',
  how: 'Estira una pierna adelante, con el talón en el piso. Inclínate un poco con la espalda derecha y quédate así unos diez segundos. Luego la otra.',
  tip: 'Si tienes prótesis de cadera, no te inclines: solo estira la pierna.',
  reps: 6,
  unit: 'veces',
  view: 0.8,
  cue: (n) => (n < 6 ? 'Bien. Ahora la otra pierna.' : null),
};

const RESPIRAR: Exercise = {
  move: 'deepBreath',
  title: 'Respira profundo',
  how: 'Toma aire por la nariz mientras abres los brazos. Bota el aire por la boca al bajarlos.',
  tip: 'Para terminar, con calma.',
  reps: 4,
  unit: 'respiraciones',
  view: 0.2,
  cue: (n) => (n < 4 ? 'Otra vez: toma aire…' : null),
};

export const ROUTINES: Record<Level, readonly Exercise[]> = {
  sentado: [MARCHA, BRAZOS, RODILLA, RODILLAS_AFUERA, ESTIRAR_BRAZOS, ESTIRAR_PIERNAS, RESPIRAR],
  'de-pie': [MARCHA, BRAZOS, LEVANTARSE, PIERNA_COSTADO, TALONES, PIES_EN_LINEA, ESTIRAR_BRAZOS, ESTIRAR_PIERNAS, RESPIRAR],
  torso: [{ ...BRAZOS, reps: 5 }, ESTIRAR_BRAZOS, RESPIRAR],
  ...wheelRoutines({ knee: RODILLA, stand: LEVANTARSE, stretchArms: ESTIRAR_BRAZOS, stretchLegs: ESTIRAR_PIERNAS }),
};

/** Descanso entre ejercicios. */
export const REST_S = 20;
/** Descanso después de esta parte: entre series, el de su rueda. */
export const restAfter = (ex: Exercise): number => ex.rest ?? REST_S;
/**
 * Minutos aproximados de cada forma, con explicaciones, demostraciones y descansos.
 * Sentado es la forma habitual: coincide con los minutos publicados de la rutina.
 * Las ruedas cuentan sus descansos completos entre series (se pueden acortar) y
 * no incluyen la caminata, que se hace aparte con la Caminata.
 */
export const ROUTINE_MINUTES: Record<Level, number> = { torso: 5, sentado: 12, 'de-pie': 16, A: 35, B: 35, C: 70, D: 65 };
/** Respiración guiada: segundos para tomar aire (y los mismos para botarlo). */
export const BREATH_MS = 4000;

const WORDS = [
  'cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez',
  'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte',
];
export const counted = (n: number) => {
  const w = WORDS[n] ?? String(n);
  return w.charAt(0).toUpperCase() + w.slice(1);
};
export const inWords = (n: number) => WORDS[n] ?? String(n);

/* ---------- Ejercicios y series ---------- */

/** La primera serie (o un ejercicio sin series) abre un paso del avance. */
const opens = (e: Exercise) => (e.serie?.n ?? 1) === 1;

/** Las partes del mismo ejercicio: todas sus series, o él solo. */
export function seriesOf(list: readonly Exercise[], i: number): number[] {
  let a = i;
  while (a > 0 && !opens(list[a]!)) a--;
  let b = i;
  while (b + 1 < list.length && !opens(list[b + 1]!)) b++;
  return Array.from({ length: b - a + 1 }, (_, k) => a + k);
}

/** El avance por ejercicios (una serie no es otro ejercicio): cuántos hay, en cuál vas y cuáles hiciste completos. */
export function stepsOf(list: readonly Exercise[], i: number, done: readonly number[]): { total: number; current: number; done: number[] } {
  const starts = list.flatMap((e, k) => (opens(e) ? [k] : []));
  const current = starts.filter((k) => k <= i).length - 1;
  const complete = starts.flatMap((k, step) => (seriesOf(list, k).every((j) => done.includes(j)) ? [step] : []));
  return { total: starts.length, current, done: complete };
}

/** Lo de caminar se hace en el camino; lo demás, junto a la silla. */
export const sceneFor = (ex: Exercise): StageScene =>
  GAIT_STRIDE[ex.move] !== undefined || ex.move === 'figureEight' || ex.move === 'stairStep' ? 'camino' : 'silla';

/* ---------- Estado de la rutina ---------- */

export type ExercisePhase = 'listo' | 'demostracion' | 'preparado' | 'ejercicio' | 'comprobacion';
export type Phase =
  | { kind: 'inicio' }
  | { kind: 'camara' }
  /** Con cámara, antes del primer ejercicio: dónde poner el celular para que te vea entero. */
  | { kind: 'encuadre'; paused?: true }
  | { kind: ExercisePhase; i: number }
  | { kind: 'pausa'; i: number; resume: ExercisePhase | 'descanso' }
  | { kind: 'descanso'; i: number }
  | { kind: 'fin' };

/** Tu rueda: en qué semana del programa vas y si tu doctora le puso «+» (riesgo de caídas). */
export interface WheelPlan {
  plus: boolean;
  week: number;
}

export interface State {
  level: Level;
  /** Solo con una rueda. */
  plan: WheelPlan | null;
  phase: Phase;
  camera: boolean;
  /** Repeticiones observadas o confirmadas; nunca el ritmo del avatar. */
  reps: number;
  guidedReps: number;
  done: number[];
}

export type Action =
  | { type: 'empezar'; level: Form; withCamera?: boolean }
  | { type: 'empezar'; level: Wheel; plan: WheelPlan; withCamera?: boolean }
  | { type: 'camara'; enabled: boolean }
  | { type: 'camara-perdida' }
  | { type: 'encuadrado' }
  | { type: 'narrado'; phase: 'listo' | 'preparado'; i: number }
  | { type: 'explicado' }
  | { type: 'demostrado' }
  | { type: 'ya' }
  | { type: 'rep'; n: number }
  | { type: 'ritmo' }
  | { type: 'hecho' }
  | { type: 'repetir' }
  | { type: 'siguiente' }
  | { type: 'descansar' }
  | { type: 'seguir' }
  | { type: 'terminar' };

export const START: State = { level: 'sentado', plan: null, phase: { kind: 'inicio' }, camera: false, reps: 0, guidedReps: 0, done: [] };

/** Cada evento nuevo acredita como máximo una repetición, nunca un salto acumulado. */
export const nextRepetition = (current: number, observed: number): number =>
  Number.isInteger(observed) && observed > current ? current + 1 : current;

/**
 * La cámara solo cuenta lo que sabe medir (ver RULES). La respiración y los
 * estiramientos sostenidos siempre van con ritmo de guía y piden «Lo hice».
 */
export const usesPose = (s: State): boolean => s.camera && RULES[ROUTINES[s.level]['i' in s.phase ? s.phase.i : 0]!.move] !== undefined;

export function reducer(s: State, a: Action): State {
  const list = ROUTINES[s.level];
  const p = s.phase;
  const mark = (i: number) => (s.reps * 2 >= list[i]!.reps && !s.done.includes(i) ? [...s.done, i] : s.done);
  const after = (i: number, done: number[], reps = s.reps): State => ({
    ...s, reps, done, phase: i + 1 < list.length ? { kind: 'descanso', i } : { kind: 'fin' },
  });
  // La serie siguiente del mismo ejercicio ya se explicó y se mostró: vuelve directo a «ahora tú».
  const next = (i: number): State => {
    const to = list[i + 1];
    return { ...s, reps: 0, guidedReps: 0, phase: { kind: to && !opens(to) ? 'preparado' : 'listo', i: i + 1 } };
  };
  switch (a.type) {
    case 'empezar':
      if (p.kind !== 'inicio') return s;
      return { ...START, level: a.level, plan: 'plan' in a ? a.plan : null, phase: a.withCamera ? { kind: 'camara' } : { kind: 'listo', i: 0 } };
    case 'camara':
      return p.kind === 'camara' ? { ...s, camera: a.enabled, phase: a.enabled ? { kind: 'encuadre' } : { kind: 'listo', i: 0 } } : s;
    case 'encuadrado':
      return p.kind === 'encuadre' && !p.paused ? { ...s, phase: { kind: 'listo', i: 0 } } : s;
    case 'camara-perdida':
      if (!s.camera) return s;
      // Sin cámara no hay nada que acomodar: sigue directo con el ritmo de guía.
      if (p.kind === 'encuadre') return {
        ...s, camera: false, phase: p.paused ? { kind: 'pausa', i: 0, resume: 'listo' } : { kind: 'listo', i: 0 },
      };
      if ('i' in p && p.kind !== 'pausa')
        return { ...s, camera: false, phase: { kind: 'pausa', i: p.i, resume: p.kind } };
      return { ...s, camera: false };
    case 'narrado':
      if (p.kind !== a.phase || p.i !== a.i) return s;
      return { ...s, phase: { kind: p.kind === 'listo' ? 'demostracion' : 'ejercicio', i: p.i } };
    case 'explicado':
      return p.kind === 'listo' ? { ...s, phase: { kind: 'demostracion', i: p.i } } : s;
    case 'demostrado':
      return p.kind === 'demostracion' ? { ...s, phase: { kind: 'preparado', i: p.i } } : s;
    case 'ya':
      // Comenzar no obliga a esperar la explicación ni la demostración: tú decides cuándo.
      return p.kind === 'listo' || p.kind === 'demostracion' || p.kind === 'preparado' ? { ...s, phase: { kind: 'ejercicio', i: p.i } } : s;
    case 'rep': {
      if (p.kind !== 'ejercicio' || !usesPose(s) || !Number.isInteger(a.n) || a.n !== s.reps + 1) return s;
      const target = list[p.i]!.reps;
      return a.n < target ? { ...s, reps: a.n } : after(p.i, [...s.done.filter((n) => n !== p.i), p.i], target);
    }
    case 'ritmo': {
      if (p.kind !== 'ejercicio' || usesPose(s)) return s;
      const guidedReps = s.guidedReps + 1;
      if (guidedReps < list[p.i]!.reps) return { ...s, guidedReps };
      // Entre series se descansa sin acreditar nada: al terminar la última, «Lo hice» cuenta todas.
      const ex = list[p.i]!;
      if (ex.serie && ex.serie.n < ex.serie.of) return after(p.i, s.done, 0);
      return { ...s, guidedReps, phase: { kind: 'comprobacion', i: p.i } };
    }
    case 'hecho': {
      if (p.kind !== 'comprobacion') return s;
      const parts = seriesOf(list, p.i);
      return after(p.i, [...s.done.filter((n) => !parts.includes(n)), ...parts], list[p.i]!.reps);
    }
    case 'repetir':
      return 'i' in p ? { ...s, reps: 0, guidedReps: 0, phase: { kind: 'listo', i: p.i } } : s;
    case 'siguiente':
      // La palabra «siguiente» nunca omite explicación, demostración ni práctica.
      return p.kind === 'descanso' ? next(p.i) : s;
    case 'descansar':
      if (p.kind === 'encuadre' && !p.paused) return { ...s, phase: { ...p, paused: true } };
      return 'i' in p && p.kind !== 'pausa' ? { ...s, phase: { kind: 'pausa', i: p.i, resume: p.kind } } : s;
    case 'seguir':
      if (p.kind === 'encuadre' && p.paused) return { ...s, phase: { kind: 'encuadre' } };
      if (p.kind === 'pausa') return p.resume === 'descanso' ? next(p.i) : { ...s, phase: { kind: p.resume, i: p.i } };
      return p.kind === 'descanso' ? next(p.i) : s;
    case 'terminar':
      if (p.kind === 'inicio' || p.kind === 'camara' || p.kind === 'encuadre' || p.kind === 'fin') return s;
      return { ...s, done: p.kind === 'descanso' ? s.done : mark(p.i), phase: { kind: 'fin' } };
  }
}

/** Postura de descanso que prepara el ejercicio: sentado, de pie junto a la silla o de pie en el camino. */
export function restFor(ex: Exercise): Move {
  const posture = postureOf(ex.move);
  if (posture === 'chair') return 'holdChair';
  return posture === 'standing' && sceneFor(ex) === 'camino' ? 'idle' : 'seatedRest';
}
