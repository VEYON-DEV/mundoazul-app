import { useSceneMusic } from '../../../lib/music/use-scene-music';

/** Comparte el único reproductor y la preferencia de música de toda la app. */
export function useMovementMusic(active: boolean) {
  return useSceneMusic('movimiento', active);
}
