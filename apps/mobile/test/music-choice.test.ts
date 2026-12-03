import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({ raw: null as string | null, writes: [] as string[] }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-file-system', () => ({
  Paths: { document: 'test' },
  File: class {
    get exists() { return storage.raw !== null; }
    textSync() { return storage.raw; }
    async write(raw: string) { storage.raw = raw; storage.writes.push(raw); }
  },
}));

beforeEach(() => { vi.resetModules(); storage.raw = null; storage.writes = []; });

describe('elección de música por escena', () => {
  it('conserva el silencio de la versión anterior al incorporar canciones elegidas', async () => {
    storage.raw = JSON.stringify({ enabled: false });
    const prefs = await import('../src/lib/music/music-prefs');
    expect(prefs.getMusicPrefs()).toEqual({ enabled: false, tracks: {} });
    prefs.setSceneTrack('movimiento', 'carefree');
    await vi.waitFor(() => expect(JSON.parse(storage.raw!)).toEqual({ enabled: false, tracks: { movimiento: 'carefree' } }));
    vi.resetModules();
    expect((await import('../src/lib/music/music-prefs')).getMusicPrefs()).toEqual({ enabled: false, tracks: { movimiento: 'carefree' } });
  });

  it('recuerda una canción diferente por mundo y por selector sin reactivar la música', async () => {
    const prefs = await import('../src/lib/music/music-prefs');
    prefs.setMusicEnabled(false);
    prefs.setSceneTrack('selector', 'wanderlust');
    prefs.setSceneTrack('mente', 'snowfall');
    prefs.setSceneTrack('movimiento', 'carefree');
    await vi.waitFor(() => expect(JSON.parse(storage.raw!).tracks).toEqual({ selector: 'wanderlust', mente: 'snowfall', movimiento: 'carefree' }));
    vi.resetModules();
    expect((await import('../src/lib/music/music-prefs')).getMusicPrefs()).toEqual({ enabled: false, tracks: { selector: 'wanderlust', mente: 'snowfall', movimiento: 'carefree' } });
  });

  it('ignora escenas y archivos desconocidos conservando las elecciones válidas', async () => {
    storage.raw = JSON.stringify({ enabled: true, tracks: { mente: 'childhood', digital: 'https://other.invalid/track.mp3', archivo: 'carefree', ciudad: null } });
    const prefs = await import('../src/lib/music/music-prefs');
    expect(prefs.getMusicPrefs()).toEqual({ enabled: true, tracks: { mente: 'childhood' } });
    prefs.setSceneTrack('digital', 'arbitrary-file' as never);
    prefs.setSceneTrack('not-a-world' as never, 'carefree');
    expect(prefs.getMusicPrefs().tracks).toEqual({ mente: 'childhood' });
    expect(storage.writes).toHaveLength(0);
  });

  it('recupera una preferencia corrupta y recorre las seis canciones en ambos sentidos', async () => {
    storage.raw = '{';
    const prefs = await import('../src/lib/music/music-prefs');
    expect(prefs.getMusicPrefs()).toEqual({ enabled: true, tracks: {} });
    const { TRACK_IDS, cycleMusicTrack } = await import('../src/lib/music/music-choice');
    expect(cycleMusicTrack(TRACK_IDS[0], -1)).toBe(TRACK_IDS.at(-1));
    expect(cycleMusicTrack(TRACK_IDS.at(-1)!, 1)).toBe(TRACK_IDS[0]);
    expect(new Set(TRACK_IDS.map((id) => cycleMusicTrack(id, 1))).size).toBe(6);
  });
});
