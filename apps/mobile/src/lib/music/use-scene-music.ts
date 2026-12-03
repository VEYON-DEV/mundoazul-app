import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useId } from 'react';
import { useForeground } from '../use-foreground';
import { useVoice } from '../voice/context';
import { Audio } from '../voice/native';
import { SceneMusicBus } from './music-bus';
import { cycleMusicTrack, TRACK_IDS, type MusicTrackId } from './music-choice';
import { setMusicEnabled, setSceneTrack, useMusicPreferences } from './music-prefs';
import { MUSIC_TRACKS, SCENE_TRACK, type MusicScene } from './scene-catalog';

const bus = new SceneMusicBus((id) => {
  if (!Audio || !(id in MUSIC_TRACKS)) throw new Error('music-unavailable');
  return Audio.createAudioPlayer(MUSIC_TRACKS[id as keyof typeof MUSIC_TRACKS].source, {
    updateInterval: 1000, preferredForwardBufferDuration: 1, allowsExternalPlayback: false,
  });
});

const tracks = TRACK_IDS.map((id) => ({ id, title: MUSIC_TRACKS[id].title, artist: MUSIC_TRACKS[id].artist }));

/** Grabaciones incluidas en la app: una escena enfocada, sin descargas ni audio en background. */
export function useSceneMusic(scene: MusicScene | null, active = true) {
  const owner = useId();
  const focused = useIsFocused();
  const foreground = useForeground();
  const voice = useVoice();
  const preferences = useMusicPreferences();
  const enabled = preferences.enabled;
  const ducked = voice.listening || voice.preparing || voice.screenReaderEnabled ? true : voice.speaking ? 'speech' : false;
  const id = scene ? preferences.tracks[scene] ?? SCENE_TRACK[scene] : null;
  useEffect(() => {
    if (id && active && focused && foreground && enabled && Audio) bus.request(owner, id, ducked);
    else bus.release(owner);
  }, [owner, id, active, focused, foreground, enabled, ducked]);
  useEffect(() => () => bus.release(owner), [owner]);
  const toggle = useCallback(() => setMusicEnabled(!enabled), [enabled]);
  const selectTrack = useCallback((track: MusicTrackId) => {
    if (scene) setSceneTrack(scene, track);
  }, [scene]);
  const nextTrack = useCallback(() => {
    if (id) selectTrack(cycleMusicTrack(id, 1));
  }, [id, selectTrack]);
  const previousTrack = useCallback(() => {
    if (id) selectTrack(cycleMusicTrack(id, -1));
  }, [id, selectTrack]);
  const track = MUSIC_TRACKS[id ?? 'wanderlust'];
  return { enabled, toggle, trackId: id ?? 'wanderlust', tracks, selectTrack, nextTrack, previousTrack,
    title: track.title, artist: track.artist, credit: track.credit, creditURL: track.creditURL,
    licenseURL: track.licenseURL, modification: 'AAC 96 kbps; volumen, fade y repetición al reproducir.' };
}
