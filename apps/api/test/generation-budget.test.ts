import { afterEach, describe, expect, it, vi } from 'vitest';
import { GenerationBudget } from '../src/voz/generation-budget.js';

afterEach(() => vi.useRealTimers());

describe('tiempo reservado al proveedor de voz', () => {
  it('no cuenta las pausas del consumidor entre lecturas', async () => {
    vi.useFakeTimers();
    const budget = new GenerationBudget(new AbortController().signal, 100);
    expect(await budget.run(async () => 'primer audio')).toBe('primer audio');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(budget.signal.aborted).toBe(false);
    expect(await budget.run(async () => 'último audio')).toBe('último audio');
  });

  it('acumula el tiempo de las lecturas y corta un proveedor que se queda esperando', async () => {
    vi.useFakeTimers();
    const budget = new GenerationBudget(new AbortController().signal, 100);
    const first = budget.run(() => new Promise((resolve) => setTimeout(resolve, 60)));
    await vi.advanceTimersByTimeAsync(60);
    await first;
    const second = budget.run(() => new Promise((_resolve, reject) => {
      budget.signal.addEventListener('abort', () => reject(budget.signal.reason), { once: true });
    }));
    const result = second.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(41);
    expect(await result).toBeInstanceOf(Error);
    expect(budget.signal.aborted).toBe(true);
  });
});
