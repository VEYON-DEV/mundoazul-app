import type { AvatarConfig } from '@mundoazul/shared';
import { encodeAvatarRender } from '../../lib/avatar-photo/photo-files';
import type { CandidateRender } from '../../lib/avatar-photo/session';
import { requestPreview } from '../../lib/previews/shared-cache';
import { candidatePreviews } from '../../world/avatar-sample-preview';

/*
 * El candidato de las fotos, dibujado de verdad: su busto y su figura entera
 * con el dibujante compartido de las muestras (una sola cola, un solo
 * contexto). Las dos imágenes quedan fijadas mientras se muestran y mientras
 * un refinamiento las compara con las fotos; `release` las suelta. Si algo
 * falla, se cancela o llega tarde, se sueltan las que ya estaban.
 */

const VIEWS = ['busto', 'figura'] as const;

/** Rechaza cuando se cancela; `stop` quita la escucha. */
function aborted(signal: AbortSignal): { promise: Promise<never>; stop(): void } {
  let stop = () => {};
  const promise = new Promise<never>((_, reject) => {
    const abort = () => reject(new Error('Se canceló el dibujo del candidato.'));
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    stop = () => signal.removeEventListener('abort', abort);
  });
  promise.catch(() => {});
  return { promise, stop: () => stop() };
}

export async function renderCandidate(config: AvatarConfig, signal: AbortSignal): Promise<CandidateRender> {
  const shots = candidatePreviews(config);
  const leases = VIEWS.map((view) => ({ view, lease: requestPreview(shots[view]) }));
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    for (const { lease } of leases) lease.release();
  };
  const cancel = aborted(signal);
  const drawn = Promise.all(
    leases.map(async ({ view, lease }) => {
      const uri = await lease.promise;
      return { view, uri, ...(await encodeAvatarRender(uri)) };
    }),
  );
  // Si se cancela antes, soltar las imágenes hace fallar este dibujo: nadie lo espera.
  drawn.catch(() => {});
  try {
    const images = await Promise.race([drawn, cancel.promise]);
    // Llegó tarde: ya nadie lo va a mostrar.
    if (signal.aborted) throw new Error('Se canceló el dibujo del candidato.');
    return { images, release };
  } catch (error) {
    release();
    throw error;
  } finally {
    cancel.stop();
  }
}
