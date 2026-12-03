import { escenaGl } from '../../world/escena-gl';
import { PreviewCache, type PreviewLease } from './cache';
import { acquireSceneFile, closePreviewRenderer, removePreview, renderPreview } from './renderer';
import type { PreviewSource } from './types';

/*
 * The only preview cache in the app. Editor samples, the mirror and photo
 * candidates share its serial GPU queue and its single offscreen context:
 * never construct a second PreviewCache, it would compete for that context.
 */
let releaseRenderer: (() => void) | undefined;
async function closeRenderer() {
  if (!releaseRenderer) return;
  try {
    await closePreviewRenderer();
  } finally {
    releaseRenderer();
    releaseRenderer = undefined;
  }
}

const waitForIdle = () => new Promise<void>((resolve) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 250 });
  else setTimeout(resolve, 0);
});

const cache = new PreviewCache({
  remove: removePreview,
  idle: closeRenderer,
  deferBackground: waitForIdle,
});

/** A lost native context may never settle: outside scenes, every lease ends with an image or an error within this time. */
export const PREVIEW_DEADLINE_MS = 12_000;

/** Pins one rendered preview until `release()`. Release on unmount, abort, error or a late result. */
export function requestPreview(source: PreviewSource, deadlineMs = source.escena ? undefined : PREVIEW_DEADLINE_MS): PreviewLease {
  const scene = typeof source.escena === 'object' ? source.escena : undefined;
  const disk = scene?.persistir ? acquireSceneFile(source.key) : null;
  if (disk?.uri) return { uri: disk.uri, promise: Promise.resolve(disk.uri), release: disk.release };

  const reserveLegacyCapture = source.escena === true ? () => escenaGl.queueCapture() : undefined;
  const lease = cache.acquire(source.key, async () => {
    if (source.escena === true) await waitForIdle();
    // The renderer is shared by the whole batch and keeps its lease until destroyed.
    releaseRenderer ??= escenaGl.queueCapture();
    await escenaGl.waitForLiveRelease(!scene?.soloContexto && !reserveLegacyCapture);
    try {
      return await renderPreview(source, disk?.destination);
    } finally {
      if (scene?.soloContexto) await closeRenderer();
    }
  }, reserveLegacyCapture, { visible: scene?.visible, persistent: Boolean(disk) });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const release = () => {
    clearTimeout(timer);
    lease.release();
    disk?.release();
  };
  // Una escena abierta sigue esperando su foto aunque la cola tarde.
  if (deadlineMs === undefined) return { ...lease, release };

  const promise = new Promise<string>((resolve, reject) => {
    // The timeout releases without starting a second, competing native render.
    timer = setTimeout(() => {
      release();
      reject(new Error('preview_timeout'));
    }, deadlineMs);
    lease.promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
  return {
    uri: lease.uri,
    promise,
    release,
  };
}
