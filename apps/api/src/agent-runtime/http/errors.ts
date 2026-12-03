import { HttpException } from '@nestjs/common';
import { RuntimeConfigurationFailure } from '../runtime/validation.js';
import { AgentStoreFailure } from '../conversation/ports.js';

export function agentHttpFailure(error: unknown): never {
  if (error instanceof HttpException) throw error;
  if (error instanceof RuntimeConfigurationFailure || error instanceof AgentStoreFailure) {
    const status = error.code === 'forbidden' ? 403 : error.code === 'not_found' ? 404
      : ['conflict', 'lease_busy', 'lease_lost'].includes(error.code) ? 409
      : error.code === 'provider_unavailable' ? 503 : 400;
    const message = status === 403 ? 'Esta cuenta no tiene acceso a esta operación.' : status === 404 ? 'No se encontró ese registro.'
      : status === 409 ? 'El estado cambió. Actualiza y vuelve a intentarlo.' : status === 503 ? 'El proveedor no está disponible.' : 'Revisa los datos de la solicitud.';
    throw new HttpException({ code: error.code, message }, status);
  }
  if (error instanceof Error && ['probe_busy', 'agent_busy'].includes(error.message)) throw new HttpException({ code: 'busy', message: 'Hay pedidos en curso. Intenta en un momento.' }, 429);
  throw new HttpException({ code: 'unavailable', message: 'No se pudo completar la operación.' }, 503);
}

/** Safe text for SSE/TTS errors, including Nest's string response form. Never stringify a raw provider failure. */
export function publicAgentFailure(error: unknown): string {
  try { agentHttpFailure(error); }
  catch (failure) {
    if (failure instanceof HttpException) {
      const body: unknown = failure.getResponse();
      const text = typeof body === 'string' ? body : body && typeof body === 'object' && 'message' in body ? body.message : null;
      if (typeof text === 'string') return text.slice(0, 200);
    }
  }
  return 'No pude terminar. Puedes volver a hablarme.';
}
