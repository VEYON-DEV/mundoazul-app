import { describe, expect, it, vi } from 'vitest';
import { RoutineSpeech } from '../src/features/actividades/movimiento/routine-speech';

describe('fin real de la explicación', () => {
  it('no comienza la demo mientras el audio sigue pendiente, ni al interrumpirlo', async () => {
    const speech = new RoutineSpeech();
    let end!: (ok: boolean) => void;
    const demo = vi.fn();
    const pending = speech.explain(() => new Promise((resolve) => { end = resolve; }), demo);
    expect(demo).not.toHaveBeenCalled();
    end(false);
    expect(await pending).toBe(false);
    expect(demo).not.toHaveBeenCalled();
    expect(await speech.explain(async () => true, demo)).toBe(true);
    expect(demo).toHaveBeenCalledTimes(1);
  });
  it('un audio viejo que termina después de pausar/salir no cambia de fase', async () => {
    const speech = new RoutineSpeech();
    let end!: (ok: boolean) => void;
    const demo = vi.fn();
    const old = speech.explain(() => new Promise((resolve) => { end = resolve; }), demo);
    speech.cancel();
    end(true);
    expect(await old).toBe(false);
    expect(demo).not.toHaveBeenCalled();
  });
});

it('cancelar mientras acaba un conteo evita reproducir una instrucción vieja', async () => {
  const speech = new RoutineSpeech();
  let end!: () => void;
  const wait = new Promise<void>((resolve) => { end = resolve; });
  const say = vi.fn(async () => true);
  const pending = speech.explain(say, vi.fn(), wait);
  speech.cancel();
  end();
  expect(await pending).toBe(false);
  expect(say).not.toHaveBeenCalled();
});

it('una voz nativa que no responde deja disponible la salida manual, sin avanzar tarde', async () => {
  vi.useFakeTimers();
  try {
    const speech = new RoutineSpeech();
    let end!: (ok: boolean) => void;
    const demo = vi.fn();
    const pending = speech.explain(() => new Promise<boolean>((resolve) => { end = resolve; }), demo);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(await pending).toBe(false);
    end(true);
    await Promise.resolve();
    expect(demo).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});

it('un conteo bloqueado que acaba después del tope no inicia una explicación vieja', async () => {
  vi.useFakeTimers();
  try {
    const speech = new RoutineSpeech();
    let end!: () => void;
    const say = vi.fn(async () => true);
    const pending = speech.explain(say, vi.fn(), new Promise<void>((resolve) => { end = resolve; }));
    await vi.advanceTimersByTimeAsync(90_000);
    expect(await pending).toBe(false);
    end();
    await Promise.resolve();
    expect(say).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});
