import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  reader: false,
  voice: 'predeterminada' as 'predeterminada' | 'masculina' | 'femenina',
  prepare: vi.fn(),
  local: vi.fn(),
  play: vi.fn(),
  close: vi.fn(),
  device: vi.fn(),
  stop: vi.fn(async () => {}),
  mode: vi.fn(async (_options: { shouldPlayInBackground: boolean }) => {}),
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AccessibilityInfo: { isScreenReaderEnabled: async () => mocks.reader },
}));
vi.mock('expo/fetch', () => ({ fetch: vi.fn() }));
vi.mock('../src/api/auth-client', () => ({ API_URL: 'https://api.test', authClient: { getCookie: async () => 'session=test' } }));
vi.mock('../src/lib/voice/prefs', () => ({ getVoicePrefs: () => ({ enabled: true, speed: 'normal', voice: mocks.voice }), SPEED_RATE: { normal: 1 } }));
vi.mock('../src/lib/voice/speech-source', () => ({ createSpeechSource: mocks.prepare }));
vi.mock('../src/lib/voice/local-speech', () => ({ localSpeechSource: mocks.local }));
vi.mock('../src/lib/voice/speech-playback', () => ({ playStream: mocks.play }));
vi.mock('../src/lib/voice/native', () => ({
  Audio: { createAudioPlayer: vi.fn(), setAudioModeAsync: mocks.mode },
  DeviceSpeech: { stop: mocks.stop, getAvailableVoicesAsync: async () => [], speak: mocks.device },
}));

import { Speaker } from '../src/lib/voice/tts';
import { consumeAssistantOutput } from '../src/lib/voice/assistant-output';
import { AgentPlaybackLedger } from '../src/lib/voice/agent-playback';
import type { AgentEvent } from '@mundoazul/shared';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.reader = false;
  mocks.voice = 'predeterminada';
  mocks.prepare.mockReset().mockResolvedValue({ uri: 'https://api.test/audio.mp3', close: mocks.close });
  mocks.local.mockReset().mockResolvedValue(null);
  mocks.play.mockReset().mockResolvedValue('finished');
  mocks.device.mockImplementation((_text: string, options: { onDone: () => void }) => options.onDone());
});

describe('cola del personaje', () => {
  it('never retains an ephemeral screen phrase for replay, including when playback is interrupted',async()=>{
    const speaker=new Speaker();
    const pending=speaker.speak('Etiqueta de pantalla privada.',true,true,{ephemeral:true});
    expect(speaker.last).toBe('');speaker.stop();await pending;
    expect(speaker.last).toBe('');
  });
  it('cannot replay a retired personal response from local memory',async()=>{
    const speaker=new Speaker();await speaker.speak('Dato ficticio privado.',true,true);
    expect(speaker.last).toBe('Dato ficticio privado.');const attempts=mocks.prepare.mock.calls.length;
    speaker.stop();speaker.forget();expect(await speaker.speak(speaker.last,true,true)).toBe(false);
    expect(mocks.prepare).toHaveBeenCalledTimes(attempts);
  });
  it('prepares every next phrase before the preceding playback finishes, with one player', async () => {
    const finishes: (() => void)[] = [];
    mocks.play.mockImplementation((_create, _source, signal: AbortSignal) => new Promise(resolve => {
      finishes.push(() => resolve('finished'));
      signal.addEventListener('abort', () => resolve('cancelled'), { once: true });
    }));
    const phrases = ['Uno.', 'Dos.', 'Tres.', 'Cuatro.', 'Cinco.', 'Seis.'];
    const speaker = new Speaker(), speaking = vi.fn(); speaker.onSpeaking = speaking;
    async function* events(): AsyncGenerator<AgentEvent> { yield { type: 'text', delta: phrases.join(' ') }; yield { type: 'done' }; }
    const output = consumeAssistantOutput(events(), { signal: new AbortController().signal, playback: new AgentPlaybackLedger(),
      guidance: false, owns: () => true, audioVersion: () => speaker.cancellationVersion, speak: (text, observation) => speaker.speak(text, false, true, observation),
      reply: vi.fn(), action: vi.fn(), generationDone: vi.fn() });
    for (let index = 0; index < phrases.length; index++) {
      await vi.waitFor(() => expect(finishes.length).toBe(index+1));
      if (index+1 < phrases.length) {
        await vi.waitFor(() => expect(mocks.prepare.mock.calls.some(call => call[0] === phrases[index+1])).toBe(true));
      }
      finishes[index]!();
    }
    await output;
    expect(mocks.play).toHaveBeenCalledTimes(6);
    expect(speaking.mock.calls.map(call => call[0])).toEqual([true,false]);
  });

  it('does not resume or reorder an old answer after external speech stops its speaker', async () => {
    const finishes: (() => void)[] = [];
    mocks.play.mockImplementation((_create, _source, signal: AbortSignal) => new Promise(resolve => {
      finishes.push(() => resolve('finished'));
      signal.addEventListener('abort', () => resolve('cancelled'), { once: true });
    }));
    const speaker = new Speaker();
    async function* events(): AsyncGenerator<AgentEvent> { yield { type: 'text', delta: 'Uno. Dos. Tres. Cuatro. Cinco.' }; yield { type: 'done' }; }
    const output = consumeAssistantOutput(events(), { signal: new AbortController().signal, playback: new AgentPlaybackLedger(),
      guidance: false, owns: () => true, audioVersion: () => speaker.cancellationVersion, speak: (text, observation) => speaker.speak(text, false, true, observation),
      reply: vi.fn(), action: vi.fn(), generationDone: vi.fn() });
    await vi.waitFor(() => expect(finishes.length).toBe(1));
    const external = speaker.speak('Externa.', true, true);
    await vi.waitFor(() => expect(finishes.length).toBe(2));
    finishes[1]!(); await external; await output;
    expect(mocks.play).toHaveBeenCalledTimes(2);
    expect(mocks.prepare.mock.calls.some(call => ['Cuatro.','Cinco.'].includes(call[0]))).toBe(false);
  });

  it('does not replay a partially heard remote phrase through device fallback', async () => {
    const progress = vi.fn();
    mocks.play.mockImplementation(async (_create, _source, _signal, _rate, _length, observed: (milliseconds: number) => void) => {
      observed(500); return 'failed';
    });
    const speaker = new Speaker();
    expect(await speaker.speak('Una frase interrumpida.', true, true, { turnId: 'server-turn', progress })).toBe(false);
    expect(progress).toHaveBeenCalledWith(500);
    expect(mocks.device).not.toHaveBeenCalled();
    expect(mocks.prepare.mock.calls[0]?.[2]).toMatchObject({ turnId: 'server-turn' });
  });
  it('reproduce grabaciones locales sin preparar una sesión HTTP, incluso tras un fallo remoto', async () => {
    mocks.play.mockResolvedValueOnce('failed');
    const speaker = new Speaker();
    await speaker.speak('Frase que necesita la red');
    mocks.local.mockResolvedValueOnce({ uri: 'file:///fixed.mp3', origin: 'local', close: mocks.close });
    expect(await speaker.speak('Uno')).toBe(true);
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(mocks.play.mock.calls.at(-1)?.[1]).toMatchObject({ uri: 'file:///fixed.mp3', origin: 'local' });
    expect(mocks.device).toHaveBeenCalledOnce();
  });

  it('solo mantiene reproducción de fondo durante la sesión explícita y la corta al terminar', async () => {
    mocks.play.mockImplementation((_create, _source, signal: AbortSignal) => new Promise((resolve) => {
      signal.addEventListener('abort', () => resolve('cancelled'), { once: true });
    }));
    const speaker = new Speaker();
    speaker.setBackgroundAllowed(true);
    const spoken = speaker.speak('Guía solicitada', true, true);
    await vi.waitFor(() => expect(mocks.play).toHaveBeenCalledOnce());
    expect(mocks.mode.mock.calls.at(-1)?.[0]).toMatchObject({ shouldPlayInBackground: true });
    speaker.setBackgroundAllowed(false);
    expect(await spoken).toBe(false);
    expect(mocks.play.mock.calls[0]?.[2].aborted).toBe(true);
    expect(mocks.mode.mock.calls.at(-1)?.[0]).toMatchObject({ shouldPlayInBackground: false });
  });
  it('cede al lector de pantalla desde el arranque y permite reproducción explícita', async () => {
    mocks.reader = true;
    const speaker = new Speaker();
    await speaker.speak('Saludo automático');
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(mocks.device).not.toHaveBeenCalled();
    await speaker.speak('Repite mi respuesta', true, true);
    expect(mocks.play).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it('activar el lector corta la voz actual y suprime los siguientes saludos', async () => {
    mocks.play.mockImplementation((_create, _source, signal: AbortSignal) => new Promise((resolve) => {
      signal.addEventListener('abort', () => resolve('cancelled'), { once: true });
    }));
    const speaker = new Speaker();
    const spoken = speaker.speak('Respuesta');
    await vi.waitFor(() => expect(mocks.play).toHaveBeenCalledOnce());
    speaker.setScreenReaderEnabled(true);
    await spoken;
    await speaker.speak('Otro saludo');
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalled();
    expect(mocks.device).not.toHaveBeenCalled();
  });

  it('respalda un fallo de streaming con la voz del celular y evita reintentos inmediatos', async () => {
    mocks.play.mockResolvedValue('failed');
    const speaker = new Speaker();
    await speaker.speak('Primera frase');
    await speaker.speak('Segunda frase');
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(mocks.device.mock.calls.map((call) => call[0])).toEqual(['Primera frase', 'Segunda frase']);
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it('cancelar una preparación tardía no reproduce la frase vieja ni pierde la nueva', async () => {
    let ready!: (source: { uri: string; close: () => Promise<void> }) => void;
    mocks.prepare.mockImplementationOnce(() => new Promise((resolve) => { ready = resolve; }));
    const speaker = new Speaker();
    const old = speaker.speak('Frase cancelada');
    await vi.waitFor(() => expect(mocks.prepare).toHaveBeenCalledOnce());
    speaker.stop();
    const next = speaker.speak('Frase nueva');
    ready({ uri: 'https://api.test/viejo.mp3', close: mocks.close });
    await Promise.all([old, next]);
    expect(mocks.play).toHaveBeenCalledOnce();
    expect(mocks.play.mock.calls[0]?.[1].uri).toBe('https://api.test/audio.mp3');
    expect(mocks.close).toHaveBeenCalledTimes(2);
  });

  it('cierra el audio anticipado tras un fallo y usa el respaldo para las frases siguientes', async () => {
    mocks.play.mockResolvedValue('failed');
    const speaker = new Speaker();
    await speaker.speak(`${'Hola amigo. '.repeat(30)}`);
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
    expect(mocks.play).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalledTimes(2);
    expect(mocks.device.mock.calls.length).toBeGreaterThan(1);
  });

  it('cambiar voz cancela reproducción y preparación anteriores antes de hablar con la nueva', async () => {
    mocks.play.mockImplementationOnce((_create, _source, signal: AbortSignal) => new Promise((resolve) => {
      signal.addEventListener('abort', () => resolve('cancelled'), { once: true });
    }));
    const speaker = new Speaker();
    const old = speaker.speak('Una frase anterior. '.repeat(35));
    await vi.waitFor(() => expect(mocks.play).toHaveBeenCalledOnce());
    expect(mocks.prepare.mock.calls[0]?.[2].voice).toBe('predeterminada');
    mocks.voice = 'masculina';
    const next = speaker.speak('Nueva voz');
    expect(await old).toBe(false); expect(await next).toBe(true);
    expect(mocks.prepare.mock.calls.at(-1)?.[2].voice).toBe('masculina');
    expect(mocks.play).toHaveBeenCalledTimes(2);
    expect(mocks.play.mock.calls[0]?.[2].aborted).toBe(true);
  });

  it('un fallo de otra voz no bloquea la muestra de la recién elegida', async () => {
    mocks.play.mockResolvedValueOnce('failed');
    const speaker = new Speaker();
    await speaker.speak('Voz actual');
    mocks.voice = 'femenina';
    await speaker.speak('Voz nueva');
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
    expect(mocks.prepare.mock.calls[1]?.[2].voice).toBe('femenina');
  });
});
