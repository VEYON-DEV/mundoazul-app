import { describe, expect, it } from 'vitest';
import { type GestureSink, type TouchPoint, WorldGesture } from '../src/world/world-gestures';

// Lo que hacen los dedos sobre el mundo: un dedo gira o cambia de isla; dos dedos
// acercan y giran, y nunca cambian de isla al levantarlos o si el sistema cancela.
function sink() {
  const calls = { drag: [] as number[], pinch: [] as number[], twist: [] as number[] };
  const s: GestureSink = {
    drag: (dx) => calls.drag.push(dx),
    pinch: (k) => calls.pinch.push(k),
    twist: (a) => calls.twist.push(a),
  };
  return { calls, s };
}

const touch = (identifier: number, pageX: number, pageY: number): TouchPoint => ({ identifier, pageX, pageY });
/** Dos dedos separados `dist` px alrededor de (200, 400), girados `angle` radianes. */
const pair = (dist: number, angle: number, order: 'ab' | 'ba' = 'ab'): TouchPoint[] => {
  const dx = (Math.cos(angle) * dist) / 2;
  const dy = (Math.sin(angle) * dist) / 2;
  const both = [touch(1, 200 - dx, 400 - dy), touch(2, 200 + dx, 400 + dy)];
  return order === 'ab' ? both : both.reverse();
};

describe('un dedo', () => {
  it('arrastrar pasa el movimiento horizontal de a poco y deslizar al soltar cambia de isla', () => {
    const g = new WorldGesture();
    const { calls, s } = sink();
    g.begin();
    for (const dx of [5, 20, 60]) g.move([touch(1, 0, 0)], dx, s);
    expect(calls.drag).toEqual([5, 15, 40]);
    expect(g.end(-60, 4)).toBe(1);
    g.begin();
    expect(g.end(60, 4)).toBe(-1);
    // Corto o casi vertical: nada.
    g.begin();
    expect(g.end(30, 0)).toBe(0);
    g.begin();
    expect(g.end(60, 90)).toBe(0);
  });

  it('si el sistema cancela el gesto, no cambia de isla', () => {
    const g = new WorldGesture();
    g.begin();
    expect(g.end(-120, 0, true)).toBe(0);
  });
});

describe('dos dedos', () => {
  it('separar los dedos acerca y juntarlos aleja, recién cuando el gesto es claro', () => {
    const g = new WorldGesture();
    const { calls, s } = sink();
    g.begin();
    g.move(pair(100, 0), 0, s);
    g.move(pair(102, 0), 0, s);
    // 2 % no es una pinza todavía.
    expect(calls.pinch).toEqual([]);
    g.move(pair(120, 0), 0, s);
    expect(calls.pinch.length).toBe(1);
    expect(calls.pinch[0]).toBeCloseTo(1.2, 5);
    g.move(pair(60, 0), 0, s);
    expect(calls.pinch[1]).toBeCloseTo(0.5, 5);
    // El producto de lo pasado es la pinza entera: nada se pierde ni se duplica.
    expect(calls.pinch.reduce((a, b) => a * b, 1)).toBeCloseTo(0.6, 5);
    expect(calls.twist).toEqual([]);
  });

  it('girar los dedos gira la vista; un temblor al hacer la pinza no', () => {
    const g = new WorldGesture();
    const { calls, s } = sink();
    g.begin();
    g.move(pair(100, 0), 0, s);
    g.move(pair(140, 0.05), 0, s);
    expect(calls.twist).toEqual([]);
    expect(calls.pinch.length).toBe(1);
    g.move(pair(140, 0.3), 0, s);
    g.move(pair(140, 0.5), 0, s);
    expect(calls.twist.reduce((a, b) => a + b, 0)).toBeCloseTo(0.5, 5);
    // En el sentido del reloj en pantalla (y hacia abajo) el giro es positivo.
    expect(calls.twist[0]).toBeGreaterThan(0);
  });

  it('el par de dedos no cambia si el sistema reordena la lista', () => {
    const g = new WorldGesture();
    const { calls, s } = sink();
    g.begin();
    g.move(pair(100, 0, 'ab'), 0, s);
    g.move(pair(100, 0, 'ba'), 0, s);
    expect(calls.twist).toEqual([]);
    expect(calls.pinch).toEqual([]);
  });

  it('al levantar los dedos, ni el que queda arrastra ni el gesto cambia de isla', () => {
    const g = new WorldGesture();
    const { calls, s } = sink();
    g.begin();
    g.move([touch(1, 0, 0)], 10, s);
    g.move(pair(100, 0), 30, s);
    g.move(pair(160, 0), 80, s);
    g.move([touch(2, 0, 0)], 140, s);
    g.move([touch(2, 0, 0)], 160, s);
    expect(calls.drag).toEqual([10]);
    expect(g.multiTouch).toBe(true);
    expect(g.end(-160, 0)).toBe(0);
    expect(g.end(160, 0, true)).toBe(0);
    // El gesto siguiente vuelve a empezar limpio.
    g.begin();
    expect(g.multiTouch).toBe(false);
    expect(g.end(-80, 0)).toBe(1);
  });

  it('un segundo dedo que solo se apoya, sin moverse, ya impide cambiar de isla', () => {
    const g = new WorldGesture();
    const { calls, s } = sink();
    // Como llegan del sistema: el primer dedo arrastra, el segundo se apoya y se levanta sin moverse.
    g.begin();
    g.touch([touch(1, 0, 0)]);
    g.move([touch(1, -50, 0)], -50, s);
    g.touch([touch(1, -50, 0), touch(2, 100, 0)]);
    g.touch([touch(1, -50, 0)]);
    g.move([touch(1, -90, 0)], -90, s);
    expect(g.multiTouch).toBe(true);
    expect(calls.drag).toEqual([-50]);
    expect(g.end(-90, 0)).toBe(0);
  });

  it('si un tercer dedo reemplaza a uno del par, la vista no salta', () => {
    const g = new WorldGesture();
    const { calls, s } = sink();
    g.begin();
    g.touch(pair(100, 0));
    g.move(pair(100, 0), 0, s);
    // Se levanta el dedo 2 y se apoya el 3, lejos y en otro ángulo: es otro par, no una pinza.
    const swapped = [touch(1, 150, 400), touch(3, 150, 700)];
    g.touch([touch(1, 150, 400)]);
    g.touch(swapped);
    g.move(swapped, 0, s);
    // Aun sin aviso del sistema: el par se reconoce por sus dedos.
    g.move([touch(1, 150, 400), touch(4, 400, 400)], 0, s);
    expect(calls.pinch).toEqual([]);
    expect(calls.twist).toEqual([]);
    // Con el par nuevo, separarlo sí acerca.
    g.move([touch(1, 150, 400), touch(4, 450, 400)], 0, s);
    expect(calls.pinch.length).toBe(1);
    expect(calls.pinch[0]).toBeCloseTo(300 / 250, 5);
  });

  it('con los dedos casi juntos no hay medidas falsas', () => {
    const g = new WorldGesture();
    const { calls, s } = sink();
    g.begin();
    g.move(pair(4, 0), 0, s);
    g.move(pair(30, 1.4), 0, s);
    g.move(pair(31, 1.4), 0, s);
    expect(calls.pinch).toEqual([]);
    expect(calls.twist).toEqual([]);
  });
});
