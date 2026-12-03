import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HttpException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioCache } from '../src/voz/audio-cache.js';
import { type Synthesize, UpstreamError } from '../src/voz/fish-audio.js';
import { Slots, type TtsOptions, TtsService } from '../src/voz/tts.service.js';

const dirs: string[] = [];
async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'voz-test-'));
  dirs.push(dir);
  return dir;
}
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

/** Fish Audio de mentira: cada llamada queda pendiente hasta que el test la suelta. */
function fakeUpstream() {
  const calls: { text: string; resolve: (b: Buffer) => void; reject: (e: unknown) => void }[] = [];
  const synth: Synthesize = (text) => new Promise<Buffer>((resolve, reject) => calls.push({ text, resolve, reject }));
  return { synth, calls };
}

async function service(upstream: Synthesize | null, extra: Partial<TtsOptions> = {}) {
  const options: TtsOptions = { model: 'm', voiceId: 'v', cacheDir: await tempDir(), cacheMaxBytes: 1_000_000, ...extra };
  return { tts: new TtsService(options, upstream), options };
}

const waitForCalls = (up: ReturnType<typeof fakeUpstream>, count: number) =>
  vi.waitFor(() => expect(up.calls).toHaveLength(count));
const statusOf = (e: unknown) => (e instanceof HttpException ? e.getStatus() : 0);

describe('TtsService', () => {
  it('un mismo texto pedido a la vez llama una sola vez a Fish Audio', async () => {
    const up = fakeUpstream();
    const { tts } = await service(up.synth);
    const a = tts.speak('u1', 'Hola  mundo');
    const b = tts.speak('u2', ' Hola mundo ');
    await waitForCalls(up, 1);
    expect(up.calls).toHaveLength(1);
    up.calls[0]!.resolve(Buffer.from('mp3'));
    expect((await a).toString()).toBe('mp3');
    expect((await b).toString()).toBe('mp3');
  });

  it('lo ya generado sale del disco, incluso después de reiniciar', async () => {
    const up = fakeUpstream();
    const { tts, options } = await service(up.synth);
    const first = tts.speak('u1', 'Buenos días');
    await waitForCalls(up, 1);
    up.calls[0]!.resolve(Buffer.from('audio-1'));
    await first;

    const again = new TtsService(options, up.synth);
    expect((await again.speak('u1', 'Buenos días')).toString()).toBe('audio-1');
    expect(up.calls).toHaveLength(1);
  });

  it('respeta el máximo de llamadas a la vez y responde 503 cuando la cola está llena', async () => {
    const up = fakeUpstream();
    const { tts } = await service(up.synth, { maxConcurrent: 2, maxWaiting: 1 });
    const p1 = tts.speak('u', 'uno');
    const p2 = tts.speak('u', 'dos');
    const p3 = tts.speak('u', 'tres');
    await waitForCalls(up, 2);
    expect(up.calls.map((c) => c.text)).toEqual(['uno', 'dos']);
    await expect(tts.speak('u', 'cuatro')).rejects.toSatisfy((e) => statusOf(e) === 503);

    up.calls[0]!.resolve(Buffer.from('1'));
    await p1;
    await waitForCalls(up, 3);
    expect(up.calls.map((c) => c.text)).toEqual(['uno', 'dos', 'tres']);
    up.calls[1]!.resolve(Buffer.from('2'));
    up.calls[2]!.resolve(Buffer.from('3'));
    expect((await p2).toString()).toBe('2');
    expect((await p3).toString()).toBe('3');
  });

  it('un error de Fish Audio da 502, no se guarda y se puede reintentar', async () => {
    const up = fakeUpstream();
    const { tts } = await service(up.synth);
    const failed = tts.speak('u', 'hola');
    await waitForCalls(up, 1);
    up.calls[0]!.reject(new UpstreamError(500));
    await expect(failed).rejects.toSatisfy((e) => statusOf(e) === 502);

    const retry = tts.speak('u', 'hola');
    await waitForCalls(up, 2);
    expect(up.calls).toHaveLength(2);
    up.calls[1]!.resolve(Buffer.from('ok'));
    expect((await retry).toString()).toBe('ok');
  });

  it('limita los pedidos por persona', async () => {
    const up = fakeUpstream();
    const { tts } = await service(up.synth, { perUserMax: 2 });
    void tts.speak('u', 'a');
    void tts.speak('u', 'b');
    await expect(tts.speak('u', 'c')).rejects.toSatisfy((e) => statusOf(e) === 429);
    void tts.speak('otra', 'c'); // otra persona no se ve afectada
    await waitForCalls(up, 3);
    expect(up.calls.map((c) => c.text)).toEqual(['a', 'b', 'c']);
  });

  it('sin clave de Fish Audio responde 503', async () => {
    const { tts } = await service(null);
    expect(tts.available).toBe(false);
    await expect(tts.speak('u', 'hola')).rejects.toSatisfy((e) => statusOf(e) === 503);
  });
});

describe('Slots', () => {
  it('quien espera demasiado recibe 503 y no ocupa turno', async () => {
    const slots = new Slots(1, 5, 20);
    const release = await slots.acquire();
    await expect(slots.acquire()).rejects.toSatisfy((e) => statusOf(e) === 503);
    expect(slots.queued).toBe(0);
    release();
    release(); // liberar dos veces no suma turnos de más
    expect(slots.running).toBe(0);
  });
});

describe('AudioCache', () => {
  it('al pasar el tope borra lo que hace más tiempo no se pide', async () => {
    const dir = await tempDir();
    const cache = new AudioCache(dir, 100);
    await cache.put('a', Buffer.alloc(40));
    await cache.put('b', Buffer.alloc(40));
    expect(await cache.get('a')).not.toBeNull(); // "a" pasa a ser la más reciente
    await cache.put('c', Buffer.alloc(40)); // 120 > 100 → se va "b"
    expect(await cache.get('b')).toBeNull();
    expect(await cache.get('a')).not.toBeNull();
    expect(await cache.get('c')).not.toBeNull();
    expect(cache.size).toBeLessThanOrEqual(100);
    expect((await readdir(dir)).sort()).toEqual(['a.mp3', 'c.mp3']);
  });
});
