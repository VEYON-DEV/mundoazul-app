import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SpeechSessions } from '../src/voz/speech-sessions.js';
import { TtsService } from '../src/voz/tts.service.js';

const dirs: string[] = [];
afterEach(async () => { await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true }))); });
async function make() {
  const cacheDir = await mkdtemp(join(tmpdir(), 'voice-persona-'));
  dirs.push(cacheDir);
  const synth = vi.fn(async (_text: string, _signal: AbortSignal, voiceId?: string) => Buffer.from(voiceId ?? 'unknown'));
  const stream = vi.fn(async (_text: string, _signal: AbortSignal, voiceId?: string) => (async function* () { yield Buffer.from(voiceId ?? 'unknown'); })());
  const service = new TtsService({ model: 'test', voiceId: 'legacy', voices: { masculina: 'male', femenina: 'female' }, cacheDir, cacheMaxBytes: 100_000 }, synth, stream);
  return { service, synth, stream };
}
async function collect(audio: NodeJS.ReadableStream) {
  const chunks: Buffer[] = [];
  for await (const chunk of audio) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString();
}

describe('voz elegida', () => {
  it('separa caché y deduplicación por voz, sin cambiar la predeterminada', async () => {
    const { service, synth } = await make();
    const male = service.speak('a', 'Hola', 'masculina');
    const female = service.speak('b', 'Hola', 'femenina');
    expect((await male).toString()).toBe('male');
    expect((await female).toString()).toBe('female');
    expect((await service.speak('a', 'Hola', 'masculina')).toString()).toBe('male');
    expect((await service.speak('a', 'Hola')).toString()).toBe('legacy');
    expect(synth).toHaveBeenCalledTimes(3);
  });
  it('el stream usa la selección y el mismo límite por persona entre voces', async () => {
    const { service } = await make();
    const signal = new AbortController().signal;
    const a = await service.stream('a', 'Primero', signal, 'masculina');
    await expect(service.stream('a', 'Segundo', signal, 'femenina')).rejects.toMatchObject({ status: 503 });
    expect(await collect(a)).toBe('male');
    expect(await collect(await service.stream('a', 'Hola', signal, 'femenina'))).toBe('female');
  });
  it('no sustituye una voz sin configurar por otra distinta', async () => {
    const { service } = await make();
    expect(() => service.resolveVoice('otra' as never)).toThrow();
    const noProfiles = new TtsService({ model: 'test', voiceId: 'legacy', cacheDir: dirs.at(-1)!, cacheMaxBytes: 100_000 }, null);
    expect(() => noProfiles.resolveVoice('masculina')).toThrow();
  });
  it('fija la voz en la sesión autenticada, no en la URL ni al abrirla', () => {
    const sessions = new SpeechSessions();
    const { id, voice } = sessions.issue('a', 'texto privado', 'masculina');
    expect(voice).toBe('masculina');
    expect(id).not.toContain('masculina');
    expect(() => sessions.open('b', id)).toThrow();
    const lease = sessions.open('a', id);
    expect(lease.voice).toBe('masculina');
    lease.close(); sessions.cancel('a', id);
  });
});
