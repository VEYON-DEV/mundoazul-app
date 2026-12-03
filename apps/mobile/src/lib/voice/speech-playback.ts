interface PlaybackStatus {
  playing?: boolean;
  currentTime?: number;
  duration?: number;
  didJustFinish?: boolean;
  error?: string | null;
}

/** Superficie del reproductor Expo que necesita la voz; comprobable sin Android. */
export interface StreamingPlayer {
  replace: (source: { uri: string; headers?: Record<string, string> }) => void;
  setPlaybackRate: (rate: number, quality: 'high') => void;
  play: () => void;
  pause: () => void;
  remove: () => void;
  addListener: (event: 'playbackStatusUpdate', listener: (status: PlaybackStatus) => void) => { remove: () => void };
}

export type PlaybackResult = 'finished' | 'failed' | 'cancelled';

/** Sin blob ni arrayBuffer: el reproductor consume la URL desde el primer audio. */
export function playStream(
  createPlayer: () => StreamingPlayer,
  source: { uri: string; headers?: Record<string, string> },
  signal: AbortSignal,
  rate: number,
  textLength: number,
  progress?: (milliseconds: number) => void,
  started?: () => void,
): Promise<PlaybackResult> {
  if (signal.aborted) return Promise.resolve('cancelled');
  return new Promise((resolve) => {
    let player: StreamingPlayer | undefined;
    let subscription: { remove: () => void } | undefined;
    let done = false;
    let lastPosition = 0;
    let didStart = false;
    let progressTimer: ReturnType<typeof setTimeout>;
    let maximumTimer: ReturnType<typeof setTimeout>;
    const finish = (result: PlaybackResult) => {
      if (done) return;
      done = true;
      clearTimeout(progressTimer);
      clearTimeout(maximumTimer);
      signal.removeEventListener('abort', cancel);
      subscription?.remove();
      try { player?.pause(); } catch { /* Puede haberse liberado por el sistema. */ }
      try { player?.remove(); } catch { /* La descarga debe quedar separada del siguiente audio. */ }
      resolve(result);
    };
    const cancel = () => finish('cancelled');
    const expectProgress = () => {
      clearTimeout(progressTimer);
      progressTimer = setTimeout(() => finish('failed'), 8000);
    };
    signal.addEventListener('abort', cancel, { once: true });
    expectProgress();
    maximumTimer = setTimeout(() => finish('failed'), Math.max(20_000, textLength / 9 * 1000 / rate + 15_000));
    try {
      player = createPlayer();
      subscription = player.addListener('playbackStatusUpdate', (status) => {
        if (status.error) return finish('failed');
        if (!didStart && (status.playing || (status.currentTime ?? 0) > 0)) { didStart = true; started?.(); }
        if ((status.currentTime ?? 0) > lastPosition) {
          lastPosition = status.currentTime!;
          progress?.(Math.round(lastPosition * 1000));
          expectProgress();
        }
        if (status.didJustFinish) {
          const duration = status.duration;
          if (duration !== undefined && Number.isFinite(duration) && duration > lastPosition) progress?.(Math.round(duration * 1000));
          return finish('finished');
        }
      });
      player.replace(source);
      player.setPlaybackRate(rate, 'high');
      player.play();
    } catch {
      finish('failed');
    }
  });
}
