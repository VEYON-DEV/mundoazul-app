import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { observeAudioOutput } from '../src/voz/audio-evidence.js';

describe('HTTP audio output observation without playback guesses', () => {
  it('offers the first bytes before optional SQL settles and records a single real output observation', async () => {
    const save = vi.fn(async () => { await new Promise<void>(() => {}); });
    const source = observeAudioOutput(Readable.from([Buffer.from('first'),Buffer.from('second')]),
      new AbortController().signal, performance.now(), save, vi.fn());
    const output: string[] = [];
    for await (const chunk of source) output.push(chunk.toString());
    expect(output.join('')).toBe('firstsecond');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0]).toMatchObject({ at: expect.any(Date), firstAudioMs: expect.any(Number) });
  });
  it('never claims output for an empty or cancelled stream', async () => {
    const save = vi.fn(async () => {}), abort = new AbortController(); abort.abort();
    const cancelled = observeAudioOutput(Readable.from([Buffer.from('unoffered')]), abort.signal, performance.now(), save, vi.fn());
    await expect((async () => { for await (const _chunk of cancelled) {} })()).rejects.toBeDefined();
    const empty = observeAudioOutput(Readable.from([]), new AbortController().signal, performance.now(), save, vi.fn());
    for await (const _chunk of empty) {}
    expect(save).not.toHaveBeenCalled();
  });
});
