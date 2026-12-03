import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ nativeFetch: vi.fn(), play: vi.fn(), requests: [] as { method: string; url: string; headers: Record<string, string> }[], receipt: vi.fn() }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' }, AccessibilityInfo: { isScreenReaderEnabled: async () => false } }));
vi.mock('expo/fetch', () => ({ fetch: mocks.nativeFetch }));
vi.mock('../src/api/auth-client', () => ({ API_URL: 'https://api.test', authClient: { getCookie: async () => 'session=test' } }));
vi.mock('../src/lib/voice/prefs', () => ({ getVoicePrefs: () => ({ enabled: true, speed: 'normal', voice: 'predeterminada' }), SPEED_RATE: { normal: 1 } }));
vi.mock('../src/lib/voice/local-speech', () => ({ localSpeechSource: async () => null }));
vi.mock('../src/lib/voice/speech-playback', () => ({ playStream: mocks.play }));
vi.mock('../src/lib/voice/native', () => ({
  Audio: { createAudioPlayer: vi.fn(), setAudioModeAsync: async () => {} },
  DeviceSpeech: { stop: async () => {}, getAvailableVoicesAsync: async () => [], speak: vi.fn() },
}));
import { Speaker } from '../src/lib/voice/tts';
import { voiceFetch } from '../src/lib/voice/voice-fetch';

const id = '12345678-1234-4234-8234-123456789abc';
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); mocks.requests = [];
  // Expo 58 installs its streaming implementation as global fetch on native too.
  vi.stubGlobal('fetch', mocks.nativeFetch);
  vi.stubGlobal('XMLHttpRequest', class {
    readyState = 0; status = 200; statusText = 'OK'; response = JSON.stringify({ id });
    onload?: () => void; onabort?: () => void; onreadystatechange?: () => void;
    private request = { method: '', url: '', headers: {} as Record<string, string> };
    open(method: string, url: string) { this.request.method = method; this.request.url = url; }
    setRequestHeader(name: string, value: string) { this.request.headers[name.toLowerCase()] = value; }
    getAllResponseHeaders() { return 'content-type: application/json\r\n'; }
    send() {
      mocks.requests.push(this.request); this.readyState = 4; this.onreadystatechange?.(); this.onload?.();
      if (this.request.method === 'POST') mocks.receipt();
    }
    abort() { this.onabort?.(); }
  });
  // Android expo/fetch can deliver headers, then lose body completion after abort.
  mocks.nativeFetch.mockResolvedValue({ ok: true, status: 200, json: () => new Promise(() => {}) });
  mocks.receipt.mockReset();
  mocks.play.mockResolvedValue('finished');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('native speech control transport', () => {
  it('plays the greeting and next answer when the streaming native JSON body would never settle', async () => {
    const speaker = new Speaker(), speaking = vi.fn(); speaker.onSpeaking = speaking;
    let greeting: boolean | undefined, answer: boolean | undefined;
    void speaker.speak('Hola, ¿cómo estás?', true, true).then(value => { greeting = value; });
    await vi.advanceTimersByTimeAsync(8000);
    void speaker.speak('Vamos paso a paso.', false, true).then(value => { answer = value; });
    await vi.advanceTimersByTimeAsync(8000);
    expect(greeting).toBe(true); expect(answer).toBe(true);
    expect(mocks.play).toHaveBeenCalledTimes(2);
    expect(speaker.isSpeaking).toBe(false);
    expect(speaking.mock.calls.map(call => call[0])).toEqual([true, false, true, false]);
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
    expect(mocks.requests.map(call => call.method)).toEqual(['POST', 'DELETE', 'POST', 'DELETE']);
    expect(mocks.requests[0]?.headers.cookie).toBe('session=test');
  });

  it('discards and deletes a buffered preparation interrupted before its receipt reaches JS', async () => {
    const speaker = new Speaker();
    mocks.receipt.mockImplementationOnce(() => speaker.stop());
    const result = speaker.speak('Una respuesta privada.', true, true);
    await vi.advanceTimersByTimeAsync(100);
    expect(await result).toBe(false); expect(speaker.isSpeaking).toBe(false);
    expect(mocks.play).not.toHaveBeenCalled();
    expect(mocks.requests.map(call => call.method)).toEqual(['POST', 'DELETE']);
  });

  it.each(['instance', 'pairs'])('preserves %s headers through the real XHR polyfill', async kind => {
    const values = { accept: 'application/json', cookie: 'session=test' };
    const headers = kind === 'instance' ? new Headers(values) : Object.entries(values);
    const response = voiceFetch('https://api.test/control', { headers, signal: new AbortController().signal });
    await vi.advanceTimersByTimeAsync(100);
    expect(await (await response).json()).toEqual({ id });
    expect(mocks.requests[0]?.headers).toMatchObject(values);
    expect(mocks.requests[0]?.headers).not.toHaveProperty('0');
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });
});
