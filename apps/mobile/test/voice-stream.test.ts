import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSpeechSource, type SpeechFetch } from '../src/lib/voice/speech-source';
import { playStream, type StreamingPlayer } from '../src/lib/voice/speech-playback';
import { parseWake } from '../src/lib/voice/commands';

afterEach(() => vi.useRealTimers());
const id = '12345678-1234-4234-8234-123456789abc';

describe('fuente de audio progresiva', () => {
  it('entrega al reproductor una URL autenticada, sin descargar ni poner texto en la URL', async () => {
    const fetcher = vi.fn<SpeechFetch>(async () => new Response(JSON.stringify({ id })));
    const source = await createSpeechSource('mi medicina privada', new AbortController().signal, { baseUrl: 'https://example.test', fetcher, cookie: 'session=test', web: false });
    expect(source.uri).toBe(`https://example.test/api/voz/streams/${id}/audio.mp3`);
    expect(source.uri).not.toContain('medicina');
    expect(source.headers).toMatchObject({ cookie: 'session=test' });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe('POST');
    await source.close();
    expect(fetcher.mock.calls[1]?.[1]?.method).toBe('DELETE');
    await source.close();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('rechaza IDs no válidos y conserva credenciales del navegador en web', async () => {
    const fetcher = vi.fn<SpeechFetch>(async () => new Response(JSON.stringify({ id: 'https://foreign.test/audio' })));
    await expect(createSpeechSource('hola', new AbortController().signal, { baseUrl: 'https://api.test', fetcher, web: true })).rejects.toThrow();
    expect(fetcher.mock.calls[0]?.[1]?.credentials).toBe('include');
  });

  it('descarta y cancela una preparación de audio que terminó después de interrumpirla', async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<SpeechFetch>(async (_url, init) => {
      if (init?.method === 'POST') controller.abort();
      return new Response(JSON.stringify({ id }));
    });
    await expect(createSpeechSource('hola', controller.signal, { baseUrl: 'https://api.test', fetcher, web: false })).rejects.toThrow();
    expect(fetcher.mock.calls[1]?.[1]?.method).toBe('DELETE');
  });

  it('entrega la voz elegida por POST y rechaza una API vieja que no confirma la selección', async () => {
    const fetcher = vi.fn<SpeechFetch>(async () => new Response(JSON.stringify({ id })));
    await expect(createSpeechSource('Hola', new AbortController().signal, { baseUrl: 'https://api.test', fetcher, web: false, voice: 'masculina' })).rejects.toThrow();
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toEqual({ text: '[friendly] Hola', voice: 'masculina' });
    expect(fetcher.mock.calls[1]?.[1]?.method).toBe('DELETE');
    fetcher.mockImplementation(async () => new Response(JSON.stringify({ id, voice: 'masculina' })));
    const source = await createSpeechSource('Hola', new AbortController().signal, { baseUrl: 'https://api.test', fetcher, web: false, voice: 'masculina' });
    await source.close();
  });
});

function player() {
  let notify: (status: { playing?: boolean; currentTime?: number; didJustFinish?: boolean; error?: string | null }) => void = () => {};
  const removeListener = vi.fn();
  const value: StreamingPlayer = {
    replace: vi.fn(), setPlaybackRate: vi.fn(), play: vi.fn(), pause: vi.fn(), remove: vi.fn(),
    addListener: (_event, callback) => { notify = callback; return { remove: removeListener }; },
  };
  return { value, notify: (status: Parameters<typeof notify>[0]) => notify(status), removeListener };
}

describe('reproducción progresiva', () => {
  it('reproduce una URL inmediatamente y libera el reproductor al terminar', async () => {
    const p = player();
    const result = playStream(() => p.value, { uri: 'https://api.test/audio.mp3' }, new AbortController().signal, 1, 100);
    expect(p.value.replace).toHaveBeenCalledWith({ uri: 'https://api.test/audio.mp3' });
    expect(p.value.play).toHaveBeenCalledOnce();
    p.notify({ playing: true, currentTime: 0.1 });
    p.notify({ didJustFinish: true });
    expect(await result).toBe('finished');
    expect(p.value.remove).toHaveBeenCalledOnce();
    expect(p.removeListener).toHaveBeenCalledOnce();
  });

  it('la cancelación detiene y libera la descarga nativa', async () => {
    const p = player();
    const controller = new AbortController();
    const result = playStream(() => p.value, { uri: 'https://api.test/audio.mp3' }, controller.signal, 1, 100);
    controller.abort();
    expect(await result).toBe('cancelled');
    expect(p.value.pause).toHaveBeenCalledOnce();
    expect(p.value.remove).toHaveBeenCalledOnce();
  });

  it('un error o falta de audio permite pasar al respaldo del celular', async () => {
    vi.useFakeTimers();
    const p = player();
    const failed = playStream(() => p.value, { uri: 'https://api.test/audio.mp3' }, new AbortController().signal, 1, 100);
    p.notify({ error: 'network' });
    expect(await failed).toBe('failed');
    const silent = playStream(() => player().value, { uri: 'https://api.test/audio.mp3' }, new AbortController().signal, 1, 100);
    await vi.advanceTimersByTimeAsync(8_001);
    expect(await silent).toBe('failed');
  });
});

describe('activación del avatar', () => {
  it('acepta Hey y Mini con el nombre; rechaza conversaciones ajenas', () => {
    expect(parseWake('Hey Juan, abre mis medicinas', 'Juan')).toEqual({ request: 'abre mis medicinas' });
    expect(parseWake('hey juan', 'Juan')).toEqual({ request: '' });
    expect(parseWake('Mini Juan, abre mis medicinas', 'Juan')).toEqual({ request: 'abre mis medicinas' });
    expect(parseWake('Hey Pedro', 'Juan')).toEqual({ request: 'Pedro' });
    expect(parseWake('hey que tal', 'Juan')).toEqual({ request: 'que tal' });
    expect(parseWake('vi una mini serie ayer', 'Juan')).toBeNull();
  });
});
