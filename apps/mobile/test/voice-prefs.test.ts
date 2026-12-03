import { beforeEach, describe, expect, it, vi } from 'vitest';
const storage = vi.hoisted(() => ({ raw: null as string | null }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-file-system', () => ({
  Paths: { document: 'test' },
  File: class {
    get exists() { return storage.raw !== null; }
    textSync() { return storage.raw; }
    async write(raw: string) { storage.raw = raw; }
  },
}));
beforeEach(() => { vi.resetModules(); storage.raw = null; });
describe('preferencia de voz persistente', () => {
  it('migra preferencias anteriores sin cambiar velocidad ni activación', async () => {
    storage.raw = JSON.stringify({ enabled: false, speed: 'lenta', wakeWord: false });
    const { getVoicePrefs } = await import('../src/lib/voice/prefs');
    expect(getVoicePrefs()).toMatchObject({ enabled: false, speed: 'lenta', wakeWord: false, voice: 'predeterminada' });
  });
  it('recupera la elección al reiniciar, sin deducirla del avatar', async () => {
    const prefs = await import('../src/lib/voice/prefs');
    prefs.setVoicePrefs({ voice: 'masculina' });
    vi.resetModules();
    expect((await import('../src/lib/voice/prefs')).getVoicePrefs().voice).toBe('masculina');
  });
  it('ignora un perfil desconocido conservando una opción compatible', async () => {
    storage.raw = JSON.stringify({ voice: 'id-arbitrario', speed: 'normal' });
    expect((await import('../src/lib/voice/prefs')).getVoicePrefs().voice).toBe('predeterminada');
  });
});
