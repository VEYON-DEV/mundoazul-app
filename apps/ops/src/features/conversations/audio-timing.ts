import type { AgentOpsTurn } from '@mundoazul/shared';
import { formatSeconds } from '../../lib/format';
import type { Tone } from '../../lib/status';

// Tiempos que mide el servidor. Ninguno prueba que el audio llegara al teléfono ni que sonara: eso es el recibo de reproducción.
export const AUDIO_OUTPUT = 'Salida de audio';

/** Primer bloque de audio que el servidor ofreció a la salida HTTP, contado desde el inicio del turno. */
export function audioOutput(turn: Pick<AgentOpsTurn, 'audio_sent_at' | 'created_at'>): { text: string; tone: Tone } {
  const after = turn.audio_sent_at ? Date.parse(turn.audio_sent_at) - Date.parse(turn.created_at) : NaN;
  return Number.isFinite(after) ? { text: `${AUDIO_OUTPUT} +${formatSeconds(Math.max(0, after))} s`, tone: 'neutral' }
    : { text: `${AUDIO_OUTPUT} sin registro`, tone: 'unknown' };
}

export const METRICS = [['stt_ms', 'Dictado'], ['llm_first_token_ms', 'Primer token'], ['llm_complete_ms', 'Texto completo'],
  ['tts_first_audio_ms', 'Primer audio (servidor)'], ['total_ms', 'Generación']] as const;

export const TIMING_NOTES = [
  'Primer token, texto completo y generación cuentan desde que el servidor empieza el turno; no incluyen dictado ni reproducción.',
  'Primer audio (servidor): de la petición de audio al primer bloque ofrecido. Salida de audio: hora en que el servidor lo ofreció. '
    + 'Ninguno prueba que el audio llegara al teléfono ni que sonara.',
  'Dictado: aún sin métrica por turno; sus intentos se registran por cuenta. '
    + 'Duración del audio: solo sale de una reproducción completa y medida por la app.',
] as const;
