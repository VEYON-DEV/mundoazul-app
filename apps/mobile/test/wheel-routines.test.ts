import { describe, expect, it } from 'vitest';
import { choosePassport, readPassport, weekOf, wheelToday } from '../src/features/actividades/movimiento/passport-model';
import { RULES } from '../src/features/actividades/movimiento/pose';
import { wheelAnswer } from '../src/features/actividades/movimiento/routine-answers';
import { restFor, ROUTINES, sceneFor, START, reducer, seriesOf, stepsOf, type Exercise, type State } from '../src/features/actividades/movimiento/routine-model';
import { routineNarration } from '../src/features/actividades/movimiento/routine-narration';
import { WHEELS } from '../src/features/actividades/movimiento/wheel-routines';
import { postureOf } from '../src/world/person-anim';

/** Cada ejercicio una vez, con sus repeticiones y series, como se lee en la rueda. */
const wheel = (list: readonly Exercise[]) =>
  list.filter((e) => e.serie?.n === 1).map((e) => [e.move, e.reps, e.serie!.of] as const);

describe('ruedas del pasaporte que da la doctora', () => {
  it('cada rueda trae sus ejercicios en orden, con sus repeticiones y series (la caminata va aparte)', () => {
    expect(wheel(ROUTINES.A)).toEqual([
      ['ballSqueeze', 12, 3], ['bottleLift', 12, 3], ['kneeExtension', 12, 3], ['sitToStand', 12, 3], ['tandemWalk', 15, 3], ['armStretch', 3, 3],
    ]);
    expect(wheel(ROUTINES.B)).toEqual([
      ['bottleLift', 12, 3], ['ballSqueeze', 12, 3], ['partialSquat', 12, 3], ['toeHeelWalk', 14, 3], ['chestStretch', 3, 3], ['armStretch', 3, 3],
    ]);
    expect(wheel(ROUTINES.C)).toEqual([
      ['towelWring', 12, 3], ['bottleLift', 12, 3], ['sitToStand', 12, 3], ['obstacleWalk', 5, 8], ['figureEight', 2, 3], ['legStretch', 6, 3], ['armStretch', 3, 3],
    ]);
    expect(wheel(ROUTINES.D)).toEqual([
      ['towelWring', 12, 3], ['bottleLift', 12, 3], ['sitToStand', 12, 3], ['stairStep', 20, 3], ['balloonTap', 10, 2], ['figureEight', 2, 2], ['armStretch', 3, 3], ['legStretch', 6, 3],
    ]);
    // En la A, levantarse va con ayuda.
    expect(ROUTINES.A.find((e) => e.move === 'sitToStand')!.title).toBe('Levántate con ayuda');
  });

  it('entre series se descansa lo de su rueda; la última serie no lleva descanso propio', () => {
    for (const w of WHEELS) {
      const list = ROUTINES[w];
      for (const e of list) {
        if (e.serie!.n < e.serie!.of) expect(e.rest, `${w} ${e.move}`).toBe(w === 'A' || w === 'B' ? 60 : 120);
        else expect(e.rest).toBeUndefined();
      }
    }
  });

  it('los ejercicios nuevos nunca se cuentan por cámara: ritmo de guía y «Lo hice»', () => {
    for (const move of ['ballSqueeze', 'bottleLift', 'towelWring', 'chestStretch', 'partialSquat', 'tandemWalk', 'toeHeelWalk', 'obstacleWalk', 'figureEight', 'stairStep', 'balloonTap'] as const)
      expect(RULES[move], move).toBeUndefined();
  });

  it('lo que es caminando va en el camino, de pie; lo demás, junto a la silla', () => {
    const walking = new Set(['tandemWalk', 'toeHeelWalk', 'obstacleWalk', 'figureEight', 'stairStep', 'balloonTap']);
    for (const w of WHEELS) for (const e of ROUTINES[w]) {
      expect(sceneFor(e), e.move).toBe(walking.has(e.move) ? 'camino' : 'silla');
      if (walking.has(e.move)) expect(restFor(e)).toBe('idle');
    }
    expect(postureOf('partialSquat')).toBe('standing');
  });

  it('sin cámara: entre series descansa sin acreditar, la serie siguiente no repite la explicación y «Lo hice» cuenta todas', () => {
    let s: State = reducer(START, { type: 'empezar', level: 'B', plan: { plus: true, week: 3 } });
    expect(s.plan).toEqual({ plus: true, week: 3 });
    s = reducer(s, { type: 'camara', enabled: false });
    s = reducer(reducer(reducer(s, { type: 'explicado' }), { type: 'demostrado' }), { type: 'ya' });
    const reps = ROUTINES.B[0]!.reps;
    for (let serie = 1; serie <= 3; serie++) {
      for (let n = 0; n < reps; n++) s = reducer(s, { type: 'ritmo' });
      if (serie < 3) {
        expect(s.phase).toEqual({ kind: 'descanso', i: serie - 1 });
        expect(s.done).toEqual([]);
        s = reducer(s, { type: 'seguir' });
        expect(s.phase).toEqual({ kind: 'preparado', i: serie });
        s = reducer(s, { type: 'ya' });
      }
    }
    expect(s.phase).toEqual({ kind: 'comprobacion', i: 2 });
    s = reducer(s, { type: 'hecho' });
    expect(s.done).toEqual([0, 1, 2]);
    expect(s.phase).toEqual({ kind: 'descanso', i: 2 });
    // El siguiente ejercicio sí se explica y se muestra.
    expect(reducer(s, { type: 'siguiente' }).phase).toEqual({ kind: 'listo', i: 3 });
    expect(stepsOf(ROUTINES.B, 3, s.done)).toEqual({ total: 6, current: 1, done: [0] });
  });

  it('con cámara, cada serie de lo que sí sabe contar acredita lo que vio', () => {
    const i = ROUTINES.A.findIndex((e) => e.move === 'kneeExtension');
    expect(RULES.kneeExtension).toBeDefined();
    let s: State = { ...START, level: 'A', plan: { plus: false, week: 1 }, camera: true, phase: { kind: 'ejercicio', i } };
    for (let n = 1; n <= 12; n++) s = reducer(s, { type: 'rep', n });
    expect(s.done).toEqual([i]);
    expect(s.phase).toEqual({ kind: 'descanso', i });
    expect(seriesOf(ROUTINES.A, i + 1)).toEqual([i, i + 1, i + 2]);
    expect(stepsOf(ROUTINES.A, i, s.done).done).toEqual([]);
  });

  it('la narración dice las series, la serie que sigue, el descanso y la caminata de su semana', () => {
    const at = (level: 'A' | 'B' | 'C' | 'D', phase: State['phase'], plan = { plus: false, week: 1 }): string =>
      routineNarration({ ...START, level, plan, phase })!;
    expect(at('B', { kind: 'listo', i: 0 })).toContain('Son tres series de doce veces.');
    expect(at('B', { kind: 'preparado', i: 1 })).toMatch(/^Serie dos de tres\./);
    expect(at('C', { kind: 'descanso', i: 0 })).toContain('Descansa dos minutos.');
    expect(at('A', { kind: 'descanso', i: 0 })).toContain('Descansa un minuto.');
    expect(at('A', { kind: 'descanso', i: 2 })).toContain('Descansa un momento.');
    expect(at('B', { kind: 'fin' })).toContain('Camina dos minutos, cinco veces');
    expect(at('B', { kind: 'fin' }, { plus: false, week: 7 })).toContain('Camina tres veces de ocho minutos');
    expect(at('D', { kind: 'fin' }, { plus: false, week: 8 })).toContain('entre treinta y cuarenta y cinco minutos');
    expect(at('C', { kind: 'fin' }, { plus: true, week: 2 })).toContain('Camina con alguien cerca.');
    const eight = ROUTINES.C.findIndex((e) => e.move === 'figureEight');
    expect(at('C', { kind: 'listo', i: eight }, { plus: true, week: 2 })).toContain('Hazlo con alguien cerca.');
    expect(at('C', { kind: 'listo', i: 0 }, { plus: true, week: 2 })).not.toContain('alguien cerca');
    expect(at('C', { kind: 'listo', i: eight }, { plus: false, week: 2 })).not.toContain('alguien cerca');
    expect(at('C', { kind: 'fin' }, { plus: false, week: 13 })).toContain('pide que te vuelvan a evaluar');
    expect(at('C', { kind: 'fin' }, { plus: false, week: 12 })).not.toContain('evaluar');
  });

  it('la letra guardada: nunca se inventa, el «+» solo en B y C, y la semana cuenta desde que la elegiste', () => {
    expect(readPassport(null)).toBeNull();
    expect(readPassport('{"wheel":"E","plus":false,"since":"2026-11-09"}')).toBeNull();
    expect(readPassport('{"wheel":"B","since":"ayer"}')).toBeNull();
    expect(readPassport('no es json')).toBeNull();
    expect(readPassport('{"wheel":"D","plus":true,"since":"2026-11-09"}')).toEqual({ wheel: 'D', plus: false, since: '2026-11-09' });
    const p = { wheel: 'C' as const, plus: true, since: '2026-11-09' };
    expect(weekOf(p, new Date(2026, 10, 9))).toBe(1);
    expect(weekOf(p, new Date(2026, 10, 15))).toBe(1);
    expect(weekOf(p, new Date(2026, 10, 16))).toBe(2);
    expect(weekOf(p, new Date(2026, 11, 21))).toBe(7);
    expect(choosePassport(p, { wheel: 'C', plus: true }, new Date(2026, 11, 1))).toBe(p);
    expect(choosePassport(p, { wheel: 'C', plus: true }, new Date(2026, 11, 1), true)).toBe(p);
    // Pasadas las doce semanas, elegir la misma letra en la lista empieza otro programa; empezar «Mi rueda» no.
    expect(choosePassport(p, { wheel: 'C', plus: true }, new Date(2027, 1, 10))).toBe(p);
    expect(choosePassport(p, { wheel: 'C', plus: true }, new Date(2027, 1, 10), true)).toEqual({ wheel: 'C', plus: true, since: '2027-02-10' });
    expect(choosePassport(p, { wheel: 'C', plus: false }, new Date(2026, 11, 1))).toEqual({ wheel: 'C', plus: false, since: '2026-12-01' });
  });

  it('Mi rueda: tu letra sigue tu programa; otra se hace solo hoy, desde la semana 1, sin cambiar la tuya', () => {
    const p = { wheel: 'C' as const, plus: true, since: '2026-11-09' };
    const later = new Date(2026, 11, 21);
    expect(wheelToday(p, { wheel: 'C', plus: true }, later)).toEqual({ saved: p, wheel: 'C', plus: true, week: 7 });
    const other = wheelToday(p, { wheel: 'D', plus: false }, later, true);
    expect(other).toEqual({ saved: p, wheel: 'D', plus: false, week: 1 });
    expect(other.saved).toBe(p);
    expect(wheelToday(p, { wheel: 'C', plus: false }, later).saved).toBe(p);
    // Sin letra guardada, la que eliges queda como tuya.
    expect(wheelToday(null, { wheel: 'B', plus: true }, later)).toEqual({ saved: { wheel: 'B', plus: true, since: '2026-12-21' }, wheel: 'B', plus: true, week: 1 });
    expect(wheelToday(null, { wheel: 'D', plus: true }, later).plus).toBe(false);
  });

  it('entiende la letra dicha con sus sonidos y no confunde «de mi doctora» con la D', () => {
    expect(wheelAnswer('mi rueda')).toBe('mia');
    expect(wheelAnswer('la rueda de mi doctora')).toBe('mia');
    expect(wheelAnswer('rueda be más')).toEqual({ wheel: 'B', plus: true });
    expect(wheelAnswer('rueda se')).toEqual({ wheel: 'C', plus: false });
    expect(wheelAnswer('rueda de')).toEqual({ wheel: 'D', plus: false });
    expect(wheelAnswer('rueda a más')).toBeNull();
    expect(wheelAnswer('la C')).toBeNull();
    expect(wheelAnswer('la C', true)).toEqual({ wheel: 'C', plus: false });
    expect(wheelAnswer('C+', true)).toEqual({ wheel: 'C', plus: true });
    expect(wheelAnswer('me duele la rodilla')).toBeNull();
  });
});
