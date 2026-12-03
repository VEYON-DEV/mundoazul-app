import { afterEach, describe, expect, it, vi } from 'vitest';
import { groqTranscriber, pcmWave } from '../src/voz/groq-stt.js';
import { TranscriptionSessions } from '../src/voz/transcription-sessions.js';

function voice() {
  const pcm = Buffer.alloc(6400);
  for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(i % 4 ? 1200 : -1200, i);
  return pcm;
}
afterEach(() => vi.useRealTimers());

describe('Groq STT privado y acotado', () => {
  it('envía WAV mono16k, español y el modelo usado por Peluchia', async () => {
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      const form = init.body as FormData;
      expect(form.get('model')).toBe('whisper-large-v3-turbo');
      expect(form.get('language')).toBe('es');
      expect(form.get('temperature')).toBe('0');
      const wav = Buffer.from(await (form.get('file') as Blob).arrayBuffer());
      expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
      expect(wav.readUInt32LE(24)).toBe(16000);
      expect(wav.readUInt16LE(22)).toBe(1);
      expect(wav.subarray(44)).toEqual(voice());
      return new Response(JSON.stringify({ text: 'Quiero hacer ejercicio' }));
    });
    const stt = groqTranscriber('fixture-private', fetcher);
    await expect(stt(voice(), new AbortController().signal)).resolves.toBe('Quiero hacer ejercicio');
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
  });

  it('no gasta proveedor con silencio, PCM inválido o cancelación previa', async () => {
    const fetcher = vi.fn();
    const stt = groqTranscriber('fixture', fetcher);
    await expect(stt(Buffer.alloc(6400), new AbortController().signal)).resolves.toBe('');
    await expect(stt(Buffer.alloc(480002), new AbortController().signal)).rejects.toThrow();
    await expect(stt(Buffer.alloc(3201), new AbortController().signal)).rejects.toThrow();
    await expect(stt(voice(), AbortSignal.abort())).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
    expect(pcmWave(voice()).byteLength).toBe(6444);
  });

  it('no filtra cuerpo del proveedor ni acepta respuestas sin límite', async () => {
    const stt = groqTranscriber('fixture', async () => new Response('private-provider-diagnostic', { status: 429 }));
    await expect(stt(voice(), new AbortController().signal)).rejects.toThrow('transcription-unavailable');
    const huge = groqTranscriber('fixture', async () => new Response('x'.repeat(20000)));
    await expect(huge(voice(), new AbortController().signal)).rejects.toThrow('transcription-unavailable');
  });

  it('comprueba dueño, una solicitud en vuelo y cuatro llamadas por turno', async () => {
    const sessions = new TranscriptionSessions();
    const { id } = sessions.issue('a');
    expect(() => sessions.open('b', id, 0, false)).toThrow();
    const first = sessions.open('a', id, 0, false);
    expect(() => sessions.open('a', id, 1, false)).toThrow();
    first.close();
    expect(() => sessions.open('a', id, 0, false)).toThrow();
    for (let sequence = 1; sequence < 3; sequence++) sessions.open('a', id, sequence, false).close();
    expect(() => sessions.open('a', id, 3, false)).toThrow();
    const final = sessions.open('a', id, 3, true);
    final.close();
    expect(() => sessions.open('a', id, 4, true)).toThrow();
    expect(() => sessions.open('a', id, 4, false)).toThrow();
  });

  it('cancelar y vencer TTL abortan y vuelven inaccesible el turno', () => {
    vi.useFakeTimers();
    const sessions = new TranscriptionSessions({ ttlMs: 1000 });
    const a = sessions.issue('a');
    const lease = sessions.open('a', a.id, 0, false);
    expect(() => sessions.cancel('b', a.id)).toThrow();
    sessions.cancel('a', a.id);
    expect(lease.signal.aborted).toBe(true);
    expect(() => sessions.open('a', a.id, 1, true)).toThrow();
    const b = sessions.issue('a');
    const pending = sessions.open('a', b.id, 0, true);
    vi.advanceTimersByTime(1001);
    expect(pending.signal.aborted).toBe(true);
    expect(() => sessions.open('a', b.id, 1, true)).toThrow();
  });
});

it('un nuevo turno del dueño retira el anterior perdido, sin esperar 45 s', () => {
  const sessions = new TranscriptionSessions();
  const first = sessions.issue('a');
  const lease = sessions.open('a', first.id, 0, false);
  const next = sessions.issue('a');
  expect(next.id).not.toBe(first.id);
  expect(lease.signal.aborted).toBe(true);
  expect(() => sessions.open('a', first.id, 1, true)).toThrow();
  sessions.open('a', next.id, 0, true).close();
  lease.close();
});
