import { describe, expect, it } from 'vitest';
import { framingNeeds, GAP_MS, missing, P, type Point, RepCounter, RULES, seen, toFrame } from '../src/features/actividades/movimiento/pose';
import { OneEuro, PoseSmoother, Presence } from '../src/features/actividades/movimiento/pose-filters';

/** Persona sentada de frente: hombros, caderas, rodillas y tobillos; se puede mover un punto. */
function body(over: Partial<Record<number, [number, number]>> = {}) {
  const base: Record<number, [number, number]> = {
    [P.nose]: [0.5, 0.2],
    [P.shoulderL]: [0.42, 0.3],
    [P.shoulderR]: [0.58, 0.3],
    [P.elbowL]: [0.4, 0.42],
    [P.elbowR]: [0.6, 0.42],
    [P.wristL]: [0.41, 0.52],
    [P.wristR]: [0.59, 0.52],
    [P.hipL]: [0.45, 0.6],
    [P.hipR]: [0.55, 0.6],
    [P.kneeL]: [0.45, 0.62],
    [P.kneeR]: [0.55, 0.62],
    [P.ankleL]: [0.45, 0.85],
    [P.ankleR]: [0.55, 0.85],
    ...over,
  };
  const points: Point[] = Object.entries(base).map(([type, [x, y]]) => ({ type: Number(type), x, y, v: 0.95 }));
  return toFrame(points);
}

const ARMS_UP: Partial<Record<number, [number, number]>> = { [P.wristL]: [0.41, 0.08], [P.wristR]: [0.59, 0.08] };

/** Un contador con su reloj: cada cuadro llega 66 ms después del anterior (~15 por segundo). */
function counter(rule: keyof typeof RULES) {
  const c = new RepCounter(RULES[rule]!);
  let t = 0;
  return {
    c,
    push: (f: ReturnType<typeof body>, after = 66) => c.push(f, (t += after)),
    wait: (ms: number) => (t += ms),
  };
}

describe('contar repeticiones por la pose', () => {
  it('marcha sentado: cuenta una subida y bajada completa, sin duplicar arriba', () => {
    const { push } = counter('seatedMarch');
    const up = body({ [P.kneeL]: [0.45, 0.5] });
    expect(push(body()).reps).toBe(0);
    expect(push(up).reps).toBe(0);
    expect(push(up).reps).toBe(0); // sigue arriba: no suma
    expect(push(body()).reps).toBe(1);
    push(body({ [P.kneeR]: [0.55, 0.5] }));
    expect(push(body()).reps).toBe(2);
  });

  it('brazos arriba: necesita las muñecas bien por encima de los hombros', () => {
    const { push } = counter('armRaise');
    push(body());
    expect(push(body({ [P.wristL]: [0.41, 0.25], [P.wristR]: [0.59, 0.25] })).reps).toBe(0);
    expect(push(body(ARMS_UP)).reps).toBe(0);
    expect(push(body()).reps).toBe(1);
  });

  it('sentarse y pararse: cuenta al completar la vuelta a la silla', () => {
    const { push } = counter('sitToStand');
    push(body());
    const standing = body({ [P.hipL]: [0.45, 0.5], [P.hipR]: [0.55, 0.5], [P.kneeL]: [0.45, 0.68], [P.kneeR]: [0.55, 0.68] });
    expect(push(standing).reps).toBe(0);
    expect(push(body()).reps).toBe(1);
  });

  it('estira la rodilla cuenta de frente: el tobillo sube hasta cerca de la rodilla', () => {
    const { push } = counter('kneeExtension');
    // De frente, cadera, rodilla y tobillo quedan casi en línea: el ángulo de la rodilla no sirve.
    const straight = body({ [P.ankleL]: [0.45, 0.66] });
    const halfway = body({ [P.ankleL]: [0.45, 0.76] });
    push(body());
    expect(push(halfway).reps).toBe(0);
    expect(push(straight)).toMatchObject({ reps: 0, up: true });
    expect(push(halfway).reps).toBe(0); // a medio bajar todavía no
    expect(push(body()).reps).toBe(1);
    push(body({ [P.ankleR]: [0.55, 0.66] }));
    expect(push(body()).reps).toBe(2);
  });

  it('si no se ve el cuerpo, no cuenta y avisa', () => {
    const c = new RepCounter(RULES.seatedMarch!);
    const state = c.push(toFrame([{ type: P.nose, x: 0.5, y: 0.2, v: 0.9 }]), 0);
    expect(state).toMatchObject({ reps: 0, visible: false });
  });

  it('cada regla mide con solo lo que pide ver', () => {
    for (const [move, rule] of Object.entries(RULES)) {
      const only = toFrame([...body().values()].filter((p) => rule!.needs.includes(p.type)));
      expect(rule!.measure(only), move).not.toBeNull();
    }
  });
});

describe('pose: misma escala en x e y', () => {
  /** La misma persona en píxeles de un cuadro de pie de 480×640, como la manda la cámara. */
  const inPixels = () => [...body().values()].map((p) => ({ ...p, x: (p.x * 640) / 480 })); // x en anchos, y en altos

  it('con el tamaño del cuadro, x e y miden lo mismo', () => {
    const square = body();
    const camera = toFrame(inPixels(), { width: 480, height: 640 });
    for (const t of [P.shoulderL, P.kneeR, P.ankleL]) expect(camera.get(t)!.x).toBeCloseTo(square.get(t)!.x, 6);
    for (const [move, rule] of Object.entries(RULES)) expect(rule!.measure(camera), move).toBeCloseTo(rule!.measure(square)!, 6);
  });
  it('sin tamaño no cambia nada (puntos ya en la misma escala)', () => {
    const points = [...body().values()];
    expect([...toFrame(points).values()]).toEqual(points);
  });
});

describe('pose: pausa, huecos y encuadre de torso', () => {
  it('brazos no necesita ver caderas ni piernas', () => {
    const { push } = counter('armRaise');
    const crop = (up: boolean) => toFrame([...body(up ? ARMS_UP : {}).values()].filter((p) => p.type < P.hipL));
    push(crop(false));
    push(crop(true));
    expect(push(crop(false))).toMatchObject({ reps: 1, visible: true });
  });
  it('un hueco corto en la pose no borra la subida en curso', () => {
    const { c, push } = counter('armRaise');
    push(body());
    push(body(ARMS_UP));
    for (let k = 0; k < 6; k++) expect(push(toFrame([])).visible).toBe(false); // ~400 ms sin pose
    expect(push(body()).reps).toBe(1);
    expect(c.bridged).toBe(1);
    expect(c.dropped).toBe(0);
  });
  it('un hueco largo o una pausa sí obligan a empezar desde abajo', () => {
    const { c, push, wait } = counter('armRaise');
    push(body());
    push(body(ARMS_UP));
    push(toFrame([]), GAP_MS + 50);
    expect(push(body()).reps).toBe(0);
    expect(c.dropped).toBe(1);
    // También si dejan de llegar cuadros (sin ninguno vacío de por medio).
    push(body(ARMS_UP));
    wait(GAP_MS + 50);
    expect(push(body()).reps).toBe(0);
    push(body(ARMS_UP));
    c.suspend();
    expect(push(body()).reps).toBe(0);
    push(body(ARMS_UP));
    expect(push(body()).reps).toBe(1);
  });
  it('entrar ya con los brazos arriba no cuenta medio movimiento', () => {
    const { push } = counter('armRaise');
    push(body(ARMS_UP));
    expect(push(body()).reps).toBe(0);
    expect(RULES.deepBreath).toBeUndefined();
    expect(RULES.armStretch).toBeUndefined();
  });
});

describe('pose: qué falta para verte', () => {
  const sentado = framingNeeds(['seatedMarch', 'armRaise', 'kneeExtension']);
  it('antes de empezar pide la cabeza y lo de cada ejercicio que se cuenta', () => {
    expect(sentado).toEqual(expect.arrayContaining([P.nose, P.wristL, P.ankleR]));
    expect(framingNeeds(['armRaise', 'armStretch', 'deepBreath'])).not.toContain(P.ankleL);
    expect(new Set(sentado).size).toBe(sentado.length);
  });
  it('dice lo primero que hay que acomodar', () => {
    const cut = (...types: number[]) => toFrame([...body().values()].filter((p) => !types.includes(p.type)));
    expect(missing(body(), sentado)).toBeNull();
    expect(missing(toFrame([]), sentado)).toBe('todo');
    expect(missing(cut(P.ankleL, P.ankleR), sentado)).toBe('piernas');
    expect(missing(cut(P.nose), sentado)).toBe('cabeza');
    expect(missing(cut(P.wristR), sentado)).toBe('manos');
  });
});

describe('pose: suavizado y «Te veo» sin parpadeo', () => {
  it('One Euro calma el temblor quieto y sigue un movimiento de verdad', () => {
    const f = new OneEuro(1, 5);
    const out: number[] = [];
    for (let k = 0; k < 30; k++) out.push(f.filter(0.5 + (k % 2 ? 0.01 : -0.01), k * 66));
    const shake = Math.max(...out.slice(10)) - Math.min(...out.slice(10));
    expect(shake).toBeLessThan(0.02 / 3);
    let x = 0.5;
    for (let k = 30; k < 45; k++) x = f.filter(0.8, k * 66); // un salto que se queda: ~1 s después ya llegó
    expect(x).toBeCloseTo(0.8, 2);
  });
  it('un punto que duda en el borde sigue visto hasta bajar de verdad', () => {
    const s = new PoseSmoother();
    const at = (v: number, t: number) => s.push(toFrame([{ type: P.ankleL, x: 0.5, y: 0.9, v }]), t);
    expect(seen(at(0.45, 0), P.ankleL)).toBeNull();
    expect(seen(at(0.6, 66), P.ankleL)).not.toBeNull();
    expect(seen(at(0.42, 132), P.ankleL)).not.toBeNull(); // bajó un poco: sigue
    expect(seen(at(0.2, 198), P.ankleL)).toBeNull();
    // Después de un rato sin llegar, vuelve a empezar desde donde está ahora.
    const back = s.push(toFrame([{ type: P.ankleL, x: 0.1, y: 0.9, v: 0.9 }]), 2000);
    expect(back.get(P.ankleL)!.x).toBe(0.1);
  });
  it('Te veo se enciende a los 300 ms y se apaga solo tras 900 ms sin verte', () => {
    const p = new Presence();
    expect(p.push(true, 0)).toBeNull();
    expect(p.push(true, 200)).toBeNull();
    expect(p.push(true, 320)).toBe(true);
    // Cuadros sueltos sin verte no lo apagan.
    for (let t = 400; t < 2000; t += 66) p.push(Math.floor(t / 66) % 3 !== 0, t);
    expect(p.state).toBe(true);
    expect(p.flips).toBe(0);
    for (let t = 2000; t < 2800; t += 66) p.push(false, t);
    expect(p.state).toBe(true);
    expect(p.push(false, 2950)).toBe(false);
    expect(p.flips).toBe(1);
  });
  it('sin verte nunca al empezar, avisa recién a los 900 ms', () => {
    const p = new Presence();
    expect(p.push(false, 0)).toBeNull();
    expect(p.push(false, 600)).toBeNull();
    expect(p.push(false, 950)).toBe(false);
  });
});
