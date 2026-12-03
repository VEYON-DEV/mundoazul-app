import { Audio } from './native';

type Player = ReturnType<NonNullable<typeof Audio>['createAudioPlayer']>;
let player: Player | null = null;

/** Un sonidito corto al oír la palabra para despertar: avisa que el personaje ya escucha. Nunca impide escuchar. */
export function playWakeChime(): void {
  try {
    if (!Audio) return;
    player ??= Audio.createAudioPlayer(require('../../../assets/audio/wake-chime.mp3'), { updateInterval: 1000 });
    void player.seekTo(0).catch(() => undefined);
    player.play();
  } catch { /* Sin sonido, la escucha sigue igual. */ }
}
