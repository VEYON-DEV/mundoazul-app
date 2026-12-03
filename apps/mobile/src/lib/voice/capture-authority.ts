import type { PcmCapture } from '../../../modules/voice-capture';

interface CaptureAuthority { foreground: boolean; companionSessionId: string | null; companionCaptureEpoch: number | null;
  /** Dentro de la app, el «hola» que abrió este turno (su número): recibe lo dicho junto al llamado. */
  appWake?: number | null }

/** Native FGS/lease remains authoritative; JS only selects which authorization to request. */
export function authorizedCapture(native: PcmCapture | null, authority: () => CaptureAuthority): PcmCapture | null {
  if (!native) return null;
  return {
    async start(id) {
      const current = authority();
      if (current.companionSessionId) {
        if (!Number.isSafeInteger(current.companionCaptureEpoch) || current.companionCaptureEpoch! < 0) throw new Error('capture-intent-required');
        if (!native.startForCompanion) throw new Error('capture-companion-unavailable');
        return native.startForCompanion(id, current.companionSessionId, current.companionCaptureEpoch!);
      }
      if (!current.foreground) throw new Error('capture-foreground-required');
      if (current.appWake != null && Number.isSafeInteger(current.appWake) && native.startAfterWake) return native.startAfterWake(id, current.appWake);
      return native.start(id);
    },
    snapshot: id => native.snapshot(id), stop: id => native.stop(id), cancel: id => native.cancel(id),
    addListener: (name, callback) => native.addListener(name, callback),
  };
}
