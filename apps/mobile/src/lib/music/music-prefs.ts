import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { isMusicScene, isMusicTrack, type MusicPreferences, type MusicTrackId, readMusicPreferences } from './music-choice';
import type { MusicScene } from './scene-catalog';
const KEY = 'mundoazul.musica';
const file = () => new File(Paths.document, 'musica.json');
function read(): MusicPreferences {
  try {
    const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : file().exists ? file().textSync() : null;
    return readMusicPreferences(raw ?? null);
  } catch { return readMusicPreferences(null); }
}
let preferences = read();
let pending: string | null = null;
let saving = false;
async function persist(): Promise<void> {
  if (saving) return;
  saving = true;
  try {
    while (pending !== null) {
      const raw = pending; pending = null;
      try {
        if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, raw);
        else await file().write(raw);
      } catch { /* La preferencia sigue vigente en memoria. */ }
    }
  } finally { saving = false; }
}
const listeners = new Set<() => void>();
function update(value: MusicPreferences): void {
  preferences = value;
  pending = JSON.stringify(value);
  for (const listener of listeners) listener();
  void persist();
}

export const getMusicPrefs = (): Readonly<MusicPreferences> => preferences;

export function setMusicEnabled(value: boolean): void {
  if (value !== preferences.enabled) update({ ...preferences, enabled: value });
}
export function setSceneTrack(scene: MusicScene, track: MusicTrackId): void {
  if (!isMusicScene(scene) || !isMusicTrack(track) || preferences.tracks[scene] === track) return;
  update({ ...preferences, tracks: { ...preferences.tracks, [scene]: track } });
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function useMusicPreferences(): Readonly<MusicPreferences> {
  return useSyncExternalStore(subscribe, getMusicPrefs, getMusicPrefs);
}
export function useMusicEnabled(): boolean {
  return useMusicPreferences().enabled;
}
