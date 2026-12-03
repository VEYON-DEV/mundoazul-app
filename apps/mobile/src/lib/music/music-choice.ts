import { ISLAND_IDS } from '@mundoazul/shared';
import type { MusicScene } from './scene-catalog';

/** IDs de las seis grabaciones ya incluidas; una preferencia nunca admite una URL externa. */
export const TRACK_IDS = ['wanderlust', 'carefree', 'childhood', 'electric-dreams', 'snowfall', 'a-kind-of-hope'] as const;
export type MusicTrackId = (typeof TRACK_IDS)[number];
export interface MusicPreferences {
  enabled: boolean;
  tracks: Partial<Record<MusicScene, MusicTrackId>>;
}

export const isMusicTrack = (value: unknown): value is MusicTrackId =>
  typeof value === 'string' && (TRACK_IDS as readonly string[]).includes(value);
export const isMusicScene = (value: unknown): value is MusicScene =>
  value === 'selector' || (typeof value === 'string' && (ISLAND_IDS as readonly string[]).includes(value));

/** Conserva el interruptor antiguo y descarta solo elecciones inválidas. */
export function readMusicPreferences(raw: string | null): MusicPreferences {
  const result: MusicPreferences = { enabled: true, tracks: {} };
  if (!raw) return result;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return result; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return result;
  const candidate = data as Record<string, unknown>;
  result.enabled = candidate.enabled !== false;
  if (candidate.tracks && typeof candidate.tracks === 'object' && !Array.isArray(candidate.tracks)) {
    for (const [scene, track] of Object.entries(candidate.tracks)) {
      if (isMusicScene(scene) && isMusicTrack(track)) result.tracks[scene] = track;
    }
  }
  return result;
}

export function cycleMusicTrack(current: MusicTrackId, direction: 1 | -1): MusicTrackId {
  return TRACK_IDS[(TRACK_IDS.indexOf(current) + direction + TRACK_IDS.length) % TRACK_IDS.length]!;
}
