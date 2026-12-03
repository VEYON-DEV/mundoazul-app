import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ platform: { OS: 'android' }, native: vi.fn(), buffered: vi.fn(), browser: vi.fn() }));
vi.mock('react-native', () => ({ Platform: mocks.platform }));
vi.mock('expo/fetch', () => ({ fetch: mocks.native }));
vi.mock('whatwg-fetch', () => ({ fetch: mocks.buffered }));
import { voiceFetch } from '../src/lib/voice/voice-fetch';
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', mocks.native); mocks.platform.OS = 'android'; });
afterEach(() => vi.unstubAllGlobals());

describe('voice transport boundaries', () => {
  it.each(['android', 'ios'])('keeps %s control receipts buffered and SSE progressive', async os => {
    mocks.platform.OS = os;
    const abort = new AbortController();
    const controls: RequestInit[] = [
      { method: 'POST', headers: { accept: 'application/json', cookie: 'test' }, signal: abort.signal, body: '{}' },
      { method: 'DELETE', headers: new Headers({ Accept: 'application/json' }), signal: abort.signal },
      { headers: [['accept', 'application/json']], credentials: 'omit', signal: abort.signal },
    ];
    for (const init of controls) {
      await voiceFetch('https://api.test/control', init);
      expect(mocks.buffered).toHaveBeenLastCalledWith('https://api.test/control', { ...init, headers: Object.fromEntries(new Headers(init.headers).entries()) });
    }
    const stream = { headers: { Accept: 'TEXT/EVENT-STREAM; charset=utf-8' }, signal: abort.signal, body: '{}' };
    await voiceFetch('https://api.test/agent/turns', stream);
    expect(mocks.native).toHaveBeenCalledExactlyOnceWith('https://api.test/agent/turns', stream);
    expect(mocks.buffered).toHaveBeenCalledTimes(3);
  });
  it('uses browser fetch for web streams with credentials and cancellation intact', async () => {
    mocks.platform.OS = 'web'; vi.stubGlobal('fetch', mocks.browser); const abort = new AbortController();
    const init: RequestInit = { headers: { accept: 'text/event-stream' }, credentials: 'include', signal: abort.signal };
    await voiceFetch('https://api.test/turns', init);
    expect(mocks.browser).toHaveBeenCalledExactlyOnceWith('https://api.test/turns', init);
    expect(mocks.native).not.toHaveBeenCalled(); expect(mocks.buffered).not.toHaveBeenCalled();
  });
});
