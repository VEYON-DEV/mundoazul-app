import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finished } from 'node:stream/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fishAudioStream, MAX_AUDIO_BYTES, type SynthesizeStream } from '../src/voz/fish-audio.js';
import { SpeechSessions } from '../src/voz/speech-sessions.js';
import { Slots, TtsService, type TtsOptions } from '../src/voz/tts.service.js';

const dirs: string[] = [];
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function service(upstream: SynthesizeStream, maxConcurrent = 1, options: Partial<TtsOptions> = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'voz-stream-test-'));
  dirs.push(dir);
  return new TtsService({ model: 'm', voiceId: 'v', cacheDir: dir, cacheMaxBytes: 1_000_000, maxConcurrent, maxWaiting: 0, ...options }, null, upstream);
}

async function collect(source: AsyncIterable<Uint8Array>) {
  const parts: Uint8Array[] = [];
  for await (const part of source) parts.push(part);
  return Buffer.concat(parts).toString();
}

describe('voz progresiva', () => {
  it('entrega el primer audio antes de que termine Fish y cachea solo el resultado completo', async () => {
    let finish!: () => void;
    const gate = new Promise<void>((resolve) => { finish = resolve; });
    const synth = vi.fn<SynthesizeStream>(async () => (async function* () {
      yield Buffer.from('primero');
      await gate;
      yield Buffer.from('-ultimo');
    })());
    const tts = await service(synth);
    const audio = await tts.stream('u', 'Hola', new AbortController().signal);
    const reader = audio[Symbol.asyncIterator]();
    expect((await reader.next()).value.toString()).toBe('primero');
    finish();
    expect((await reader.next()).value.toString()).toBe('-ultimo');
    expect((await reader.next()).done).toBe(true);
    expect(await collect(await tts.stream('u', 'Hola', new AbortController().signal))).toBe('primero-ultimo');
    expect(synth).toHaveBeenCalledTimes(1);
  });

  it('cancelar corta el proveedor, libera concurrencia y no guarda un audio parcial', async () => {
    let providerSignal!: AbortSignal;
    let calls = 0;
    const tts = await service(async (_text, signal) => {
      providerSignal = signal;
      const first = ++calls === 1;
      return (async function* () {
        yield Buffer.from('inicio');
        if (first) await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
        yield Buffer.from('-fin');
      })();
    });
    const controller = new AbortController();
    const audio = await tts.stream('u', 'Mismo texto', controller.signal);
    const settled = finished(audio).catch(() => {});
    const reader = audio[Symbol.asyncIterator]();
    await reader.next();
    controller.abort();
    await settled;
    expect(providerSignal.aborted).toBe(true);
    expect(await collect(await tts.stream('u', 'Mismo texto', new AbortController().signal))).toBe('inicio-fin');
    expect(calls).toBe(2);
  });

  it('rechaza un proveedor vacío o que supera el tamaño máximo antes de enviar audio', async () => {
    const empty = await service(async () => (async function* () {})());
    await expect(empty.stream('u', 'hola', new AbortController().signal)).rejects.toThrow();
    const large = await service(async () => (async function* () { yield Buffer.alloc(MAX_AUDIO_BYTES + 1); })());
    await expect(large.stream('u', 'hola', new AbortController().signal)).rejects.toThrow();
  });

  it('cancela una espera en cola sin gastar un turno ni llamar al proveedor', async () => {
    const slots = new Slots(1, 1, 1000);
    const release = await slots.acquire();
    const controller = new AbortController();
    const queued = slots.acquire(controller.signal);
    expect(slots.queued).toBe(1);
    controller.abort();
    await expect(queued).rejects.toThrow();
    expect(slots.queued).toBe(0);
    release();
    expect(slots.running).toBe(0);
  });

  it('un timeout durante el audio corta al proveedor y libera el turno', async () => {
    let providerSignal!: AbortSignal;
    let calls = 0;
    const tts = await service(async (_text, signal) => {
      providerSignal = signal;
      const first = ++calls === 1;
      return (async function* () {
        yield Buffer.from('inicio');
        if (first) await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      })();
    }, 1, { upstreamTimeoutMs: 500 });
    const audio = await tts.stream('u', 'hola', new AbortController().signal);
    const settled = finished(audio).catch((error: unknown) => error);
    const reader = audio[Symbol.asyncIterator]();
    await reader.next();
    await settled;
    expect(providerSignal.aborted).toBe(true);
    expect(await collect(await tts.stream('u', 'otra frase', new AbortController().signal))).toBe('inicio');
  });

  it('no cachea un audio que supera el límite después del primer chunk', async () => {
    let calls = 0;
    const tts = await service(async () => (async function* () {
      calls += 1;
      yield Buffer.from('inicio');
      yield Buffer.alloc(MAX_AUDIO_BYTES);
    })());
    for (let n = 0; n < 2; n++) {
      await expect(collect(await tts.stream('u', 'hola', new AbortController().signal))).rejects.toThrow();
    }
    expect(calls).toBe(2);
  });

  it('aplica la cuota de la persona antes de volver a llamar a Fish', async () => {
    const synth = vi.fn<SynthesizeStream>(async () => (async function* () { yield Buffer.from('audio'); })());
    const tts = await service(synth, 1, { perUserMax: 1 });
    await collect(await tts.stream('u', 'hola', new AbortController().signal));
    await expect(tts.stream('u', 'otro', new AbortController().signal)).rejects.toMatchObject({ status: 429 });
    expect(synth).toHaveBeenCalledOnce();
  });

  it('el tiempo pausado por el consumidor no consume el presupuesto de Fish', async () => {
    vi.useFakeTimers();
    const tts = await service(async () => (async function* () { yield Buffer.from('audio'); })(), 1, { upstreamTimeoutMs: 20 });
    const audio = await tts.stream('u', 'hola', new AbortController().signal);
    await vi.advanceTimersByTimeAsync(500);
    expect(await collect(audio)).toBe('audio');
  });

  it('una persona no ocupa todos los turnos de generación', async () => {
    const synth = vi.fn<SynthesizeStream>(async () => (async function* () { yield Buffer.from('audio'); })());
    const tts = await service(synth, 2);
    const a = new AbortController();
    const b = new AbortController();
    const first = await tts.stream('a', 'primera', a.signal);
    const ended = finished(first).catch(() => {});
    await expect(tts.stream('a', 'segunda', a.signal)).rejects.toMatchObject({ status: 503 });
    expect(await collect(await tts.stream('b', 'tercera', b.signal))).toBe('audio');
    expect(synth).toHaveBeenCalledTimes(2);
    a.abort();
    await ended;
    expect(await collect(await tts.stream('a', 'cuarta', new AbortController().signal))).toBe('audio');
  });
});

describe('adaptador Fish', () => {
  it.each([undefined, 'otra-voz'])('envía a Fish la referencia resuelta (%s)', async (selected) => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(Buffer.from('mp3')));
    vi.stubGlobal('fetch', fetcher);
    const synth = fishAudioStream({ apiKey: 'test-only', model: 'm', voiceId: 'actual' });
    expect(await collect(await synth('hola', new AbortController().signal, selected))).toBe('mp3');
    const init = fetcher.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body)).reference_id).toBe(selected ?? 'actual');
  });

  it('expone chunks HTTP sin concatenarlos y cancela la lectura al cerrar', async () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(Buffer.from('uno')); }, cancel });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { headers: { 'content-type': 'audio/mpeg' } })));
    const synth = fishAudioStream({ apiKey: 'test-only', model: 'm', voiceId: 'v' });
    const chunks = await synth('hola', new AbortController().signal);
    const reader = chunks[Symbol.asyncIterator]();
    expect((await reader.next()).value.toString()).toBe('uno');
    await reader.return?.();
    expect(cancel).toHaveBeenCalledOnce();
  });
});

describe('sesiones de reproducción', () => {
  it('otro usuario no puede leer, reproducir ni cancelar la sesión', () => {
    const sessions = new SpeechSessions();
    const { id } = sessions.issue('a', 'contenido privado');
    expect(() => sessions.peek('b', id)).toThrow();
    expect(() => sessions.open('b', id)).toThrow();
    expect(() => sessions.cancel('b', id)).toThrow();
    expect(sessions.open('a', id).text).toBe('contenido privado');
    sessions.cancel('a', id);
  });

  it('expira una preparación sin reproducción', () => {
    vi.useFakeTimers();
    const sessions = new SpeechSessions({ ttlMs: 50 });
    const { id } = sessions.issue('a', 'hola');
    vi.advanceTimersByTime(51);
    expect(() => sessions.peek('a', id)).toThrow();
  });

  it('la reproducción tiene su propio plazo y no se corta al caducar la preparación', () => {
    vi.useFakeTimers();
    const sessions = new SpeechSessions({ ttlMs: 50, activeTtlMs: 100 });
    const { id } = sessions.issue('a', 'hola');
    const lease = sessions.open('a', id);
    vi.advanceTimersByTime(51);
    expect(lease.signal.aborted).toBe(false);
    sessions.peek('a', id);
    vi.advanceTimersByTime(50);
    expect(lease.signal.aborted).toBe(true);
    expect(() => sessions.peek('a', id)).toThrow();
    lease.close();
  });

  it('acota sesiones pendientes y reintentos; HEAD no consume una reproducción', () => {
    const sessions = new SpeechSessions({ maxPerUser: 1, maxPending: 2, maxReads: 2 });
    const { id } = sessions.issue('a', 'hola');
    sessions.peek('a', id);
    sessions.peek('a', id);
    expect(() => sessions.issue('a', 'otra')).toThrow();
    const first = sessions.open('a', id);
    expect(() => sessions.open('a', id)).toThrow();
    first.close();
    sessions.open('a', id).close();
    expect(() => sessions.open('a', id)).toThrow();
    sessions.cancel('a', id);
    expect(sessions.issue('a', 'otra').id).toBeTruthy();
  });
});
