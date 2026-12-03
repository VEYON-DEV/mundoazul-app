import { describe, expect, it } from 'vitest';
import { asksFallRisk, balancePoints, chairPoints, gaitPoints, passportFor, pointsOf, wheelFor } from '../src/features/actividades/movimiento/sppb';
import { EXAMPLE, flowReducer, type Flow, type FlowAction, START, timesOf } from '../src/features/actividades/movimiento/therapy-flow';
import { lineFor, REVEAL, SAY } from '../src/features/actividades/movimiento/therapy-speech';
import { PASSPORTS, passportLabel } from '../src/features/actividades/movimiento/passport-model';

const run = (...actions: FlowAction[]): Flow => actions.reduce(flowReducer, START);
const none = { falls: 0, doctor: false, memory: false } as const;

describe('SPPB: la cuenta de cada prueba', () => {
  it('equilibrio: juntos y medio paso valen 1 cada uno; en línea 2 con 10 s y 1 desde 3 s', () => {
    expect(balancePoints([])).toBe(0);
    expect(balancePoints([9.9])).toBe(0);
    // Sin los 10 s en juntos, lo demás no cuenta aunque venga.
    expect(balancePoints([4, 10, 10])).toBe(0);
    expect(balancePoints([10, 7])).toBe(1);
    expect(balancePoints([10, 10, 2.99])).toBe(2);
    expect(balancePoints([10, 10, 3])).toBe(3);
    expect(balancePoints([10, 10, 9.99])).toBe(3);
    expect(balancePoints([10, 10, 10])).toBe(4);
  });

  it('4 metros: los cortes de la hoja, con centésimas, y 0 si no pudo', () => {
    expect([gaitPoints(null), gaitPoints(4.81), gaitPoints(4.819), gaitPoints(4.82), gaitPoints(6.2), gaitPoints(6.209), gaitPoints(6.21), gaitPoints(8.7), gaitPoints(8.71)])
      .toEqual([0, 4, 4, 3, 3, 3, 2, 2, 1]);
  });

  it('cinco veces de la silla: los cortes de la hoja y 0 pasado el minuto', () => {
    expect([chairPoints(null), chairPoints(11.199), chairPoints(11.2), chairPoints(13.69), chairPoints(13.7), chairPoints(16.69), chairPoints(16.7), chairPoints(60), chairPoints(60.01)])
      .toEqual([0, 4, 3, 3, 2, 2, 1, 1, 0]);
  });

  it('la rueda sale del total: 0–3 A, 4–6 B, 7–9 C, 10–12 D', () => {
    expect([0, 3, 4, 6, 7, 9, 10, 12].map(wheelFor)).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D']);
  });

  it('el «+» va solo en B y C: marcha lenta, dos caídas, una con médico o memoria', () => {
    const c = { balance: [10, 10, 10], gait: 4.9, chair: 17 }; // 4 + 3 + 1 = 8: C
    expect(pointsOf(c)).toEqual({ balance: 4, gait: 3, chair: 1, total: 8 });
    expect(passportFor(c, none)).toEqual({ wheel: 'C', plus: false });
    expect(passportFor(c, { ...none, falls: 1 })).toEqual({ wheel: 'C', plus: false });
    expect(passportFor(c, { ...none, falls: 1, doctor: true })).toEqual({ wheel: 'C', plus: true });
    expect(passportFor(c, { ...none, falls: 2 })).toEqual({ wheel: 'C', plus: true });
    expect(passportFor(c, { ...none, memory: true })).toEqual({ wheel: 'C', plus: true });
    // 4 m en 5,01 s es menos de 0,8 m/s: «+» sin preguntar.
    const slow = { ...c, gait: 5.01 };
    expect(asksFallRisk(slow)).toBe(false);
    expect(passportFor(slow, null)).toEqual({ wheel: 'C', plus: true });
    expect(asksFallRisk({ ...c, gait: 5 })).toBe(true);
    // A y D nunca llevan «+», ni se pregunta.
    const d = { balance: [10, 10, 10], gait: 4, chair: 10 };
    expect(asksFallRisk(d)).toBe(false);
    expect(passportFor(d, { falls: 2, doctor: true, memory: true })).toEqual({ wheel: 'D', plus: false });
    const a = { balance: [5], gait: null, chair: null };
    expect(passportFor(a, null)).toEqual({ wheel: 'A', plus: false });
  });
});

describe('Mi prueba física, paso a paso', () => {
  it('sin los 10 s en una postura, pasa directo a caminar', () => {
    expect(run({ type: 'empezar' }, { type: 'postura', seconds: 10 }, { type: 'postura', seconds: 4.2 })).toMatchObject({ balance: [10, 4.2], step: { kind: 'marcha' } });
    expect(run({ type: 'empezar' }, { type: 'postura', seconds: 12 }, { type: 'postura', seconds: 10 }, { type: 'postura', seconds: 10 }))
      .toMatchObject({ balance: [10, 10, 10], step: { kind: 'marcha' } });
  });

  it('caminar: vale el mejor de dos intentos, o seguir con uno, o no poder', () => {
    const walking = run({ type: 'empezar' }, { type: 'postura', seconds: 3 });
    expect(flowReducer(flowReducer(walking, { type: 'intento', seconds: 6.1 }), { type: 'intento', seconds: 5.2 })).toMatchObject({ gait: 5.2, step: { kind: 'silla-una' } });
    expect(flowReducer(flowReducer(walking, { type: 'intento', seconds: 6.1 }), { type: 'marcha-lista' })).toMatchObject({ gait: 6.1, step: { kind: 'silla-una' } });
    expect(flowReducer(walking, { type: 'marcha-lista' })).toBe(walking);
    // Un doble toque (menos de un segundo) no es un intento.
    expect(flowReducer(walking, { type: 'intento', seconds: 0.4 })).toBe(walking);
    expect(flowReducer(walking, { type: 'no-camina' })).toMatchObject({ gait: null, step: { kind: 'silla-una' } });
  });

  it('pregunta caídas y memoria solo cuando pueden cambiar la letra', () => {
    const toChair = (gait: number): FlowAction[] => [{ type: 'empezar' }, { type: 'postura', seconds: 10 }, { type: 'postura', seconds: 10 }, { type: 'postura', seconds: 10 }, { type: 'intento', seconds: gait }, { type: 'marcha-lista' }];
    // C con marcha rápida: pregunta.
    const c = run(...toChair(4.9), { type: 'silla-una', ok: true }, { type: 'silla', seconds: 17 });
    expect(c.step).toEqual({ kind: 'riesgo' });
    expect(flowReducer(c, { type: 'riesgo', risk: { ...none, memory: true } })).toMatchObject({ step: { kind: 'letra' }, risk: { memory: true } });
    // No poder levantarse una vez: la silla vale 0 y no se hacen las cinco.
    expect(run(...toChair(4.9), { type: 'silla-una', ok: false })).toMatchObject({ chair: null, step: { kind: 'riesgo' } });
    // D: sin preguntas.
    expect(run(...toChair(4), { type: 'silla-una', ok: true }, { type: 'silla', seconds: 10 }).step).toEqual({ kind: 'letra' });
    // Pasado el minuto no se guarda el tiempo real: vale 0 igual.
    expect(run(...toChair(4), { type: 'silla-una', ok: true }, { type: 'silla', seconds: 200 }).chair).toBe(61);
  });

  it('el ejemplo es una C+ ya hecha, marcada como ejemplo; repetir empieza de cero', () => {
    expect(run({ type: 'ejemplo' })).toBe(EXAMPLE);
    expect(EXAMPLE.demo).toBe(true);
    expect(passportFor(timesOf(EXAMPLE), EXAMPLE.risk)).toEqual({ wheel: 'C', plus: true });
    expect(flowReducer(EXAMPLE, { type: 'repetir' })).toBe(START);
    expect(flowReducer(EXAMPLE, { type: 'empezar' })).toBe(EXAMPLE);
  });
});

describe('Mi prueba física: lo que dice tu personaje', () => {
  it('conserva las instrucciones de cada prueba y el ejemplo se anuncia como ejemplo', () => {
    expect(lineFor(START, false)).toBeNull();
    expect(lineFor(run({ type: 'empezar' }), true)).toMatch(new RegExp('^' + SAY.juntos + '.*di listo'));
    expect(lineFor(run({ type: 'empezar' }, { type: 'postura', seconds: 10 }), true)).toContain(SAY.semi);
    const walking = run({ type: 'empezar' }, { type: 'postura', seconds: 2 });
    expect(lineFor(walking, false)).toContain(SAY.marcha);
    expect(lineFor(flowReducer(walking, { type: 'intento', seconds: 5 }), false)).toBe(SAY.otra);
    expect(lineFor(EXAMPLE, false)).toBe(SAY.ejemplo);
    expect(Object.keys(REVEAL).sort()).toEqual(PASSPORTS.map(passportLabel).sort());
    expect(lineFor({ ...EXAMPLE, demo: false }, false)).toBe(REVEAL['C+']);
  });

  it('sin cámara le pide al acompañante marcar el inicio del equilibrio', () => {
    const balance = run({ type: 'empezar' });
    expect(lineFor(balance, false)).toContain('quien te acompaña marca el inicio');
    expect(lineFor(balance, false)).not.toContain('di listo');
  });
});
