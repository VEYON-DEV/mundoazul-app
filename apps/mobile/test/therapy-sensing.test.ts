import { describe, expect, it } from 'vitest';
import { P, type Point, toFrame } from '../src/features/actividades/movimiento/pose';
import { HOLD } from '../src/features/actividades/movimiento/sppb';
import { flowReducer, type Flow, type FlowAction, START } from '../src/features/actividades/movimiento/therapy-flow';
import { BalanceWatch, ChairWatch, LOST_MS, seatedForChair, STILL_MS } from '../src/features/actividades/movimiento/therapy-sensing';

/** Una persona de frente (coordenadas 0..1, y hacia abajo); se puede mover un punto. */
function person(base: Record<number, [number, number]>, over: Partial<Record<number, [number, number]>> = {}) {
  const all = { ...base, ...over } as Record<number, [number, number]>;
  const points: Point[] = Object.entries(all).map(([type, [x, y]]) => ({ type: Number(type), x, y, v: 0.95 }));
  return toFrame(points);
}

/** De pie: torso de 0,25; rodillas 0,8 torsos bajo la cadera; tobillos más abajo. */
const STANDING: Record<number, [number, number]> = {
  [P.nose]: [0.5, 0.15],
  [P.shoulderL]: [0.44, 0.25],
  [P.shoulderR]: [0.56, 0.25],
  [P.hipL]: [0.46, 0.5],
  [P.hipR]: [0.54, 0.5],
  [P.kneeL]: [0.46, 0.7],
  [P.kneeR]: [0.54, 0.7],
  [P.ankleL]: [0.47, 0.9],
  [P.ankleR]: [0.53, 0.9],
};
/** Sentado: las rodillas casi a la altura de la cadera. */
const SEATED: Record<number, [number, number]> = {
  [P.nose]: [0.5, 0.2],
  [P.shoulderL]: [0.42, 0.3],
  [P.shoulderR]: [0.58, 0.3],
  [P.hipL]: [0.45, 0.6],
  [P.hipR]: [0.55, 0.6],
  [P.kneeL]: [0.45, 0.62],
  [P.kneeR]: [0.55, 0.62],
  [P.ankleL]: [0.45, 0.85],
  [P.ankleR]: [0.55, 0.85],
};
const standing = (over?: Partial<Record<number, [number, number]>>) => person(STANDING, over);
const seated = () => person(SEATED);
const nobody = () => toFrame([]);
/** ~15 cuadros por segundo, como la cámara. */
const FRAME = 66;

describe('equilibrio por la cámara', () => {
  /** Empuja cuadros iguales durante `ms`; devuelve el último estado. */
  const hold = (w: BalanceWatch, frame: ReturnType<typeof standing>, from: number, ms: number) => {
    let state = w.current;
    for (let t = from; t <= from + ms; t += FRAME) state = w.push(frame, t);
    return state;
  };

  it('sentado o sin nadie no cuenta: busca a alguien de pie y entero', () => {
    const w = new BalanceWatch();
    expect(w.push(nobody(), 0).kind).toBe('buscando');
    expect(w.push(seated(), 66).kind).toBe('buscando');
    // Sin tobillos no sabe dónde están los pies.
    const cut = toFrame([...standing().values()].filter((p) => p.type !== P.ankleL));
    expect(w.push(cut, 132).kind).toBe('buscando');
  });

  it('de pie y quieto un momento, cuenta; a los 10 s aguantó', () => {
    const w = new BalanceWatch();
    expect(w.push(standing(), 0).kind).toBe('quieto');
    const counting = hold(w, standing(), FRAME, STILL_MS);
    expect(counting.kind).toBe('contando');
    const start = counting.kind === 'contando' ? counting.start : NaN;
    expect(start).toBeGreaterThanOrEqual(STILL_MS);
    const end = hold(w, standing(), start + FRAME, HOLD * 1000);
    expect(end).toEqual({ kind: 'fin', seconds: HOLD, moved: false });
    // Terminado, ya no cambia.
    expect(w.push(nobody(), start + 20_000)).toEqual(end);
  });

  it('un paso (un tobillo se corre) para la cuenta con lo que aguantó', () => {
    const w = new BalanceWatch();
    hold(w, standing(), 0, STILL_MS + FRAME);
    const s = w.current;
    expect(s.kind).toBe('contando');
    const start = s.kind === 'contando' ? s.start : 0;
    hold(w, standing(), start, 4000);
    // 0,1 de cuadro = 0,4 torsos: un paso.
    const step = w.push(standing({ [P.ankleL]: [0.37, 0.9] }), start + 4100);
    expect(step.kind).toBe('fin');
    expect(step.kind === 'fin' && step.moved).toBe(true);
    expect(step.kind === 'fin' && step.seconds).toBeCloseTo(4.1, 5);
  });

  it('balancearse un poco no es un paso', () => {
    const w = new BalanceWatch();
    hold(w, standing(), 0, STILL_MS + FRAME);
    const start = (w.current as { start: number }).start;
    // 0,02 de cuadro = 0,08 torsos, de un lado a otro.
    let t = start;
    for (let k = 0; k < 60; k++) w.push(standing({ [P.ankleL]: [0.47 + (k % 2 ? 0.02 : -0.02), 0.9] }), (t += FRAME));
    expect(w.current.kind).toBe('contando');
  });

  it('antes de contar, acomodar los pies vuelve a esperar que estés quieto', () => {
    const w = new BalanceWatch();
    hold(w, standing(), 0, STILL_MS - 200);
    expect(w.current.kind).toBe('quieto');
    const moved = w.push(standing({ [P.ankleR]: [0.6, 0.9] }), STILL_MS - 100);
    expect(moved).toEqual({ kind: 'quieto', since: STILL_MS - 100 });
    expect(w.push(standing({ [P.ankleR]: [0.6, 0.9] }), STILL_MS + 100).kind).toBe('quieto');
  });

  it('un hueco corto sin verte no corta la cuenta; si en él se cumplen los 10 s, aguantó', () => {
    const w = new BalanceWatch();
    hold(w, standing(), 0, STILL_MS + FRAME);
    const start = (w.current as { start: number }).start;
    hold(w, standing(), start, 9500);
    const gap = w.push(nobody(), start + 9800);
    expect(gap.kind).toBe('contando');
    expect(w.push(nobody(), start + 10_100)).toEqual({ kind: 'fin', seconds: HOLD, moved: false });
  });

  it('sin verte más de un momento mientras cuenta, ya no puede decirlo: lo marca quien acompaña', () => {
    const w = new BalanceWatch();
    hold(w, standing(), 0, STILL_MS + FRAME);
    const start = (w.current as { start: number }).start;
    const last = start + 3000;
    hold(w, standing(), start, 3000);
    w.push(nobody(), last + 500);
    const lost = w.push(nobody(), last + LOST_MS + 200);
    expect(lost.kind).toBe('perdido');
    expect(lost.kind === 'perdido' && lost.seconds).toBeCloseTo(3.5, 1);
  });
});

describe('silla por la cámara', () => {
  /** Se sienta y se para `n` veces, cada vuelta en `cycle` ms; devuelve el reloj al terminar. */
  const cycles = (w: ChairWatch, from: number, n: number, cycle = 2000) => {
    let t = from;
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < cycle / 2; i += FRAME) w.push(seated(), (t += FRAME));
      for (let i = 0; i < cycle / 2; i += FRAME) w.push(standing(), (t += FRAME));
    }
    return t;
  };

  it('cuenta cinco veces desde sentado y da el tiempo desde el «¡Ya!» hasta quedar de pie la quinta', () => {
    const go = 10_000;
    const w = new ChairWatch(go, 5);
    let t = cycles(w, go, 4);
    expect(w.current).toMatchObject({ stands: 4, seconds: null, lost: false });
    for (let i = 0; i < 1000; i += FRAME) w.push(seated(), (t += FRAME));
    const fifth = w.push(standing(), (t += FRAME));
    expect(fifth.stands).toBe(5);
    expect(fifth.seconds).toBeCloseTo((t - go) / 1000, 5);
    // Terminado, ya no suma.
    expect(w.push(seated(), t + 500)).toEqual(fifth);
  });

  it('si empezó de pie, esa no cuenta: primero tiene que verte sentado', () => {
    const go = 0;
    const w = new ChairWatch(go, 5);
    for (let t = FRAME; t < 1000; t += FRAME) w.push(standing(), t);
    expect(w.current.stands).toBe(0);
    cycles(w, 1000, 1);
    expect(w.current.stands).toBe(1);
  });

  it('a medio pararse no cuenta, y un temblor arriba no suma dos', () => {
    const w = new ChairWatch(0, 5);
    let t = 0;
    for (let i = 0; i < 10; i++) w.push(seated(), (t += FRAME));
    // Medio camino: rodillas 0,4 torsos bajo la cadera (entre 0,25 y 0,6).
    const half = person(SEATED, { [P.kneeL]: [0.45, 0.72], [P.kneeR]: [0.55, 0.72] });
    for (let i = 0; i < 10; i++) w.push(half, (t += FRAME));
    expect(w.current.stands).toBe(0);
    for (let i = 0; i < 10; i++) w.push(i % 2 ? standing() : person(STANDING, { [P.kneeL]: [0.46, 0.62], [P.kneeR]: [0.54, 0.62] }), (t += FRAME));
    expect(w.current.stands).toBe(1);
  });

  it('un hueco largo corta la que iba: hay que volver a verte sentado', () => {
    const w = new ChairWatch(0, 5);
    let t = 0;
    for (let i = 0; i < 10; i++) w.push(seated(), (t += FRAME));
    t += 900; // más que el hueco que se salva, menos que perderte
    w.push(standing(), (t += FRAME));
    expect(w.current.stands).toBe(0);
  });

  it('sin verte un rato, lo que falta lo cuenta quien acompaña', () => {
    const w = new ChairWatch(0, 5);
    const last = cycles(w, 0, 2);
    expect(w.push(nobody(), last + 500).lost).toBe(false);
    const lost = w.push(nobody(), last + LOST_MS + 100);
    expect(lost).toMatchObject({ stands: 2, lost: true, visible: false });
    // Si nunca te vio después del «¡Ya!», también.
    const never = new ChairWatch(0, 5);
    expect(never.push(nobody(), LOST_MS).lost).toBe(false);
    expect(never.push(nobody(), LOST_MS * 2 + 100).lost).toBe(true);
  });

  it('una vez (antes de las cinco): basta pararse una vez desde sentado', () => {
    const w = new ChairWatch(0, 1);
    const t = cycles(w, 0, 1);
    expect(w.current.stands).toBe(1);
    expect(w.current.seconds).not.toBeNull();
    expect(w.current.seconds!).toBeLessThanOrEqual(t / 1000);
  });
});

describe('quién lo midió, al ver la letra', () => {
  const run = (...actions: FlowAction[]): Flow => actions.reduce(flowReducer, START);

  it('cada postura y la silla recuerdan si las midió la cámara; sin decirlo, a mano', () => {
    const f = run(
      { type: 'empezar' },
      { type: 'postura', seconds: 10, measured: true },
      { type: 'postura', seconds: 10 },
      { type: 'postura', seconds: 4, measured: true },
      { type: 'intento', seconds: 4.2 },
      { type: 'intento', seconds: 4.0 },
      { type: 'silla-una', ok: true },
      { type: 'silla', seconds: 12.5, measured: true },
    );
    expect(f.measured).toEqual({ balance: [true, false, true], chair: true });
  });

  it('«no pudo» en la silla nunca dice que lo midió la cámara; empezar de nuevo lo borra', () => {
    const f = run({ type: 'empezar' }, { type: 'postura', seconds: 3, measured: true }, { type: 'no-camina' }, { type: 'silla-una', ok: true }, { type: 'silla', seconds: null, measured: true });
    expect(f.measured.chair).toBe(false);
    expect(flowReducer(f, { type: 'repetir' }).measured).toEqual({ balance: [], chair: false });
  });
});

it('el inicio automático de la cuenta de silla requiere observar a la persona sentada', () => {
  expect(seatedForChair(seated())).toBe(true);
  expect(seatedForChair(standing())).toBe(false);
  expect(seatedForChair(nobody())).toBe(false);
});
