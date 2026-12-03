import { afterEach, describe, expect, it, vi } from 'vitest';
import { scheduleFeedbackAdvance } from '../src/features/actividades/feedback-advance';

afterEach(() => vi.useRealTimers());

describe('avance automático tras la devolución de una actividad', () => {
  it('espera que termine la voz y que haya tiempo suficiente para leer', async () => {
    vi.useFakeTimers();
    const next = vi.fn();
    let heard!: (value: boolean) => void;
    const audio = new Promise<boolean>((resolve) => { heard = resolve; });
    scheduleFeedbackAdvance(audio, 3500, next);
    await vi.advanceTimersByTimeAsync(3500);
    expect(next).not.toHaveBeenCalled();
    heard(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(next).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('mantiene la devolución visible sin audio y cancela al salir o pedir más tiempo', async () => {
    vi.useFakeTimers();
    const next = vi.fn();
    const cancel = scheduleFeedbackAdvance(Promise.resolve(false), 7000, next);
    await vi.advanceTimersByTimeAsync(6999);
    expect(next).not.toHaveBeenCalled();
    cancel();
    await vi.runAllTimersAsync();
    expect(next).not.toHaveBeenCalled();
    scheduleFeedbackAdvance(Promise.resolve(false), 7000, next);
    await vi.advanceTimersByTimeAsync(7000);
    expect(next).toHaveBeenCalledOnce();
  });
});
