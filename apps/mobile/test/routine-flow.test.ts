import { describe, expect, it } from 'vitest';
import { activityById } from '@mundoazul/shared';
import { restAfter, ROUTINE_MINUTES, ROUTINES, START, reducer, type Level, type State } from '../src/features/actividades/movimiento/routine-model';
import { RULES } from '../src/features/actividades/movimiento/pose';
import { EXERCISE_MOVES, postureOf } from '../src/world/person-anim';

function ready(camera = false): State {
  let s = reducer(START, { type: 'empezar', level: 'torso', withCamera: camera });
  s = reducer(s, { type: 'camara', enabled: camera });
  s = reducer(s, { type: 'encuadrado' });
  s = reducer(s, { type: 'explicado' });
  s = reducer(s, { type: 'demostrado' });
  return s;
}

describe('rutina: explicación, demostración y práctica separadas', () => {
  it('talones solo de pie agarrado de la silla, nunca contados por cámara; el modo torso no mueve piernas', () => {
    const heels = Object.entries(ROUTINES).filter(([, list]) => list.some((e) => e.move === 'heelRaise')).map(([level]) => level);
    expect(heels).toEqual(['de-pie']);
    expect(RULES.heelRaise).toBeUndefined();
    expect(ROUTINES.torso.length).toBeGreaterThan(1);
    expect(ROUTINES.torso.every((e) => ['armRaise', 'armStretch', 'deepBreath'].includes(e.move))).toBe(true);
  });
  it('las tres formas terminan estirando y respirando, con el cuerpo ya caliente', () => {
    expect(ROUTINES.torso.slice(-2).map((e) => e.move)).toEqual(['armStretch', 'deepBreath']);
    for (const level of ['sentado', 'de-pie'] as const) expect(ROUTINES[level].slice(-3).map((e) => e.move)).toEqual(['armStretch', 'legStretch', 'deepBreath']);
  });
  it('el equilibrio va de pie con apoyo en la silla y antes de los estiramientos', () => {
    const list = ROUTINES['de-pie'].map((e) => e.move);
    expect(list.indexOf('tandemStand')).toBeGreaterThan(list.indexOf('heelRaise'));
    expect(list.indexOf('tandemStand')).toBeLessThan(list.indexOf('armStretch'));
    expect(postureOf('tandemStand')).toBe('chair');
    expect(ROUTINES.sentado.some((e) => postureOf(e.move) !== 'seated')).toBe(false);
  });
  it('los minutos que se muestran cubren al menos la práctica, las demostraciones y los descansos', () => {
    for (const level of Object.keys(ROUTINES) as Level[]) {
      const list = ROUTINES[level];
      // Cada ejercicio se muestra una vez (no en cada serie) y entre partes se descansa lo suyo.
      const moving = list.reduce((s, e, k) => s + (e.reps + ((e.serie?.n ?? 1) === 1 ? 1 : 0)) * EXERCISE_MOVES[e.move].period + (k + 1 < list.length ? restAfter(e) : 0), 0);
      expect(ROUTINE_MINUTES[level] * 60, level).toBeGreaterThan(moving * 1.2);
      // Sin inflar: no más del doble de lo que de verdad toma.
      expect(ROUTINE_MINUTES[level] * 60, level).toBeLessThan(moving * 2.2);
    }
    expect(activityById('rutina')!.minutes).toBe(ROUTINE_MINUTES.sentado);
  });
  it('lo sostenido nunca se cuenta por cámara: siempre ritmo de guía y «Lo hice»', () => {
    for (const move of ['tandemStand', 'armStretch', 'legStretch', 'deepBreath'] as const) expect(RULES[move]).toBeUndefined();
  });
  it('Siguiente y los conteos no saltan ni acreditan la explicación o la demo', () => {
    let s = reducer(START, { type: 'empezar', level: 'torso' });
    expect(s.phase.kind).toBe('listo');
    expect(reducer(s, { type: 'siguiente' })).toEqual(s);
    s = reducer(s, { type: 'explicado' });
    expect(s.phase.kind).toBe('demostracion');
    expect(reducer(s, { type: 'rep', n: 100 })).toEqual(s);
    s = reducer(s, { type: 'demostrado' });
    expect(s.phase.kind).toBe('preparado');
    expect(s.reps).toBe(0);
    expect(s.done).toEqual([]);
  });
  it('Comenzar no espera a que termine la explicación ni la demostración', () => {
    const listo = reducer(reducer(START, { type: 'empezar', level: 'torso' }), { type: 'camara', enabled: false });
    expect(reducer(listo, { type: 'ya' }).phase).toEqual({ kind: 'ejercicio', i: 0 });
    const demo = reducer(listo, { type: 'explicado' });
    expect(reducer(demo, { type: 'ya' }).phase).toEqual({ kind: 'ejercicio', i: 0 });
    expect(reducer(demo, { type: 'ya' }).reps).toBe(0);
  });
  it('con cámara, primero se acomoda el celular; sin ella no hay encuadre', () => {
    const chosen = reducer(START, { type: 'empezar', level: 'sentado', withCamera: true });
    let s = reducer(chosen, { type: 'camara', enabled: true });
    expect(s.phase).toEqual({ kind: 'encuadre' });
    expect(reducer(s, { type: 'ya' })).toEqual(s);
    expect(reducer(s, { type: 'terminar' })).toEqual(s);
    expect(reducer(s, { type: 'encuadrado' }).phase).toEqual({ kind: 'listo', i: 0 });
    // Apagar la cámara al acomodarla sigue con el ritmo de guía, sin pausa que no corresponde.
    s = reducer(s, { type: 'camara-perdida' });
    expect(s).toMatchObject({ camera: false, phase: { kind: 'listo', i: 0 } });
    expect(reducer(chosen, { type: 'camara', enabled: false }).phase).toEqual({ kind: 'listo', i: 0 });
  });
  it('sin cámara la animación lleva ritmo pero no acredita ejercicio ni avanza', () => {
    let s = reducer(ready(), { type: 'ya' });
    expect(reducer(s, { type: 'rep', n: 1 })).toEqual(s);
    for (let n = 0; n < ROUTINES.torso[0]!.reps; n++) s = reducer(s, { type: 'ritmo' });
    expect(s.phase.kind).toBe('comprobacion');
    expect(s.reps).toBe(0);
    expect(s.done).toEqual([]);
    expect(reducer(s, { type: 'siguiente' })).toEqual(s);
    s = reducer(s, { type: 'hecho' });
    expect(s.done).toEqual([0]);
    expect(s.phase.kind).toBe('descanso');
  });
  it('con cámara un conteo válido suma de uno en uno; el avatar nunca acredita', () => {
    let s = reducer(ready(true), { type: 'ya' });
    expect(reducer(s, { type: 'ritmo' })).toEqual(s);
    expect(reducer(s, { type: 'rep', n: 2 })).toEqual(s);
    s = reducer(s, { type: 'rep', n: 1 });
    expect(s.reps).toBe(1);
    expect(reducer(s, { type: 'rep', n: 1 })).toEqual(s);
    expect(reducer(s, { type: 'rep', n: Number.NaN })).toEqual(s);
  });
  it('con cámara, el estiramiento sostenido va con ritmo de guía y pide «Lo hice»: la cámara no lo cuenta', () => {
    let s = reducer(ready(true), { type: 'ya' });
    for (let n = 1; n <= ROUTINES.torso[0]!.reps; n++) s = reducer(s, { type: 'rep', n });
    s = reducer(s, { type: 'siguiente' });
    expect(ROUTINES.torso[1]!.move).toBe('armStretch');
    expect(s.camera).toBe(true);
    s = reducer(reducer(reducer(s, { type: 'explicado' }), { type: 'demostrado' }), { type: 'ya' });
    expect(reducer(s, { type: 'rep', n: 1 })).toEqual(s);
    for (let n = 0; n < ROUTINES.torso[1]!.reps; n++) s = reducer(s, { type: 'ritmo' });
    expect(s.phase).toEqual({ kind: 'comprobacion', i: 1 });
    expect(s.done).toEqual([0]);
    s = reducer(s, { type: 'hecho' });
    expect(s.done).toEqual([0, 1]);
    expect(s.phase).toEqual({ kind: 'descanso', i: 1 });
  });
  it('pausar una explicación o demo no la convierte en práctica al reanudar', () => {
    let s = reducer(reducer(START, { type: 'empezar', level: 'torso' }), { type: 'camara', enabled: false });
    s = reducer(s, { type: 'descansar' });
    expect(reducer(s, { type: 'seguir' }).phase).toEqual({ kind: 'listo', i: 0 });
    s = reducer(reducer(s, { type: 'seguir' }), { type: 'explicado' });
    expect(reducer(reducer(s, { type: 'descansar' }), { type: 'seguir' }).phase).toEqual({ kind: 'demostracion', i: 0 });
  });
  it('fallar/cerrar cámara pausa y requiere elegir seguir sin ella; no cambia en silencio a ritmo', () => {
    let s = reducer(ready(true), { type: 'ya' });
    s = reducer(s, { type: 'rep', n: 1 });
    s = reducer(s, { type: 'camara-perdida' });
    expect(s.phase.kind).toBe('pausa');
    expect(s.camera).toBe(false);
    expect(reducer(s, { type: 'ritmo' })).toEqual(s);
  });
  it('cerrar cámara también suspende el descanso entre ejercicios', () => {
    let s = reducer(ready(true), { type: 'ya' });
    for (let n = 1; n <= ROUTINES.torso[0]!.reps; n++) s = reducer(s, { type: 'rep', n });
    expect(s.phase.kind).toBe('descanso');
    s = reducer(s, { type: 'camara-perdida' });
    expect(s.phase).toEqual({ kind: 'pausa', i: 0, resume: 'descanso' });
    expect(s.camera).toBe(false);
    expect(s.done).toEqual([0]);
  });
});

it('el fin real de la explicación, la demo y el aviso encadenan la práctica, sin acreditar repeticiones', () => {
  let s = reducer(START, { type: 'empezar', level: 'de-pie' });
  s = reducer(s, { type: 'narrado', phase: 'listo', i: 0 });
  s = reducer(s, { type: 'demostrado' });
  expect(s.phase).toEqual({ kind: 'preparado', i: 0 });
  const cue = { type: 'narrado', phase: 'preparado', i: 0 } as const;
  const paused = reducer(s, { type: 'descansar' });
  expect(reducer(paused, cue)).toBe(paused);
  expect(reducer(s, { ...cue, i: 1 })).toBe(s);
  s = reducer(reducer(paused, { type: 'seguir' }), cue);
  expect(s).toMatchObject({ phase: { kind: 'ejercicio', i: 0 }, reps: 0, guidedReps: 0, done: [] });
});

it('pausar el encuadre impide avanzar aunque te vea o aunque se apague la cámara', () => {
  const starting = reducer(START, { type: 'empezar', level: 'sentado', withCamera: true });
  const framing = reducer(starting, { type: 'camara', enabled: true });
  const paused = reducer(framing, { type: 'descansar' });
  expect(reducer(paused, { type: 'encuadrado' })).toBe(paused);
  expect(reducer(paused, { type: 'camara-perdida' }).phase).toEqual({ kind: 'pausa', i: 0, resume: 'listo' });
  expect(reducer(reducer(paused, { type: 'seguir' }), { type: 'encuadrado' }).phase).toEqual({ kind: 'listo', i: 0 });
});
