import { screenObservationSchema, type AgentTurnRequest, type ScreenHint, type ScreenObservation, type ScreenUnavailable } from '@mundoazul/shared';
import type { AgentTransport } from './assistant-stream';

/**
 * Lo que dejó mirar la pantalla en este turno: la imagen, o por qué no (para que tu personaje diga qué
 * hacer en vez de negar que puede verla). [detail] es el código del celular, solo para las trazas.
 */
export type ScreenLook = { observation: ScreenObservation } | { unavailable: ScreenUnavailable; detail: string };

/** Fallos que suelen pasar solos (la pantalla se movía, tardó): vale un segundo intento en el mismo turno. */
export const SCREEN_RETRY = new Set(['too_soon', 'changed', 'screen_too_complex', 'too_slow', 'no_window', 'capture_failed']);

/** El código del celular → qué le falta, en las categorías que entiende el servidor. */
export function screenUnavailable(detail: string): ScreenUnavailable {
  switch (detail) {
    case 'screen_off': return 'off';
    case 'accessibility_off': case 'screenshot_not_allowed': return 'permission';
    case 'unsupported_android': return 'unsupported';
    case 'secure_window': return 'protected';
    case 'magnification': return 'magnified';
    default: return 'failed';
  }
}
/** La imagen de la pantalla, o por qué no la hay si la API sabe recibirlo; nada si no se intentó. */
export function screenFields(look: ScreenLook | null | undefined, owner: Pick<AgentTransport, 'screenStatus'>):
  Pick<AgentTurnRequest, 'observation' | 'screenUnavailable' | 'screenDetail'> {
  if (!look) return {};
  if ('observation' in look) return { observation: look.observation };
  return owner.screenStatus === 1 ? { screenUnavailable: look.unavailable, screenDetail: look.detail } : {};
}
/** Solo códigos cortos conocidos viajan como detalle; cualquier otro se resume. */
export function screenDetail(reason: unknown): string {
  return typeof reason === 'string' && /^[a-z_]{1,40}$/.test(reason) ? reason : 'unknown';
}

/** A visual observation lease has no authority over the microphone or conversation. */
export class CompanionScreen {
  private frame: ScreenObservation | null = null;
  clear(id?: string) { if (!id || this.frame?.id === id) this.frame = null; }
  observe(raw: unknown): ScreenObservation | null {
    const parsed = screenObservationSchema.safeParse(raw);
    this.frame = parsed.success ? parsed.data : null;
    return this.frame;
  }
  match(hint: ScreenHint): ScreenObservation | null {
    const seen = this.frame;
    return seen && hint.observationId === seen.id && hint.revision === seen.revision
      && hint.packageName === seen.packageName && hint.windowId === seen.windowId ? seen : null;
  }
  owns(frame: ScreenObservation) { return this.frame === frame; }
}

/** A destroyed native service must never leave the current spoken request awaiting an image forever. */
export async function awaitScreenObservation<T>(call:()=>Promise<T>,timeoutMs=4500):Promise<T|null>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([call(),new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);})]);}
  catch{return null;}
  finally{if(timer!==undefined)clearTimeout(timer);}
}
