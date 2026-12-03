import type { AgentOpsDelivery, AgentOpsTurn } from '@mundoazul/shared';
import { formatSeconds } from '../../lib/format';
import type { Tone } from '../../lib/status';

/** Lo que confirmó la app al reproducir: nunca afirma que la persona escuchó o leyó. */
export interface Playback { text: string; tone: Tone; detail: string }

export const PLAYBACK_SCOPE = 'Confirma lo que hizo la app, no que la persona escuchara o leyera.';

interface Facts { status: string; heardMs: number | null; durationMs: number | null }

// `heard_ms` nulo es «sin medir», nunca cero. En `not_played` el 0 guardado no es una medición: no se muestra.
function describePlayback({ status, heardMs, durationMs }: Facts): Playback {
  const heard = heardMs === null ? null : formatSeconds(heardMs);
  if (status === 'pending') {
    return { text: 'Reproducción sin confirmar', tone: 'unknown', detail: 'La app aún no confirmó cómo terminó la reproducción.' };
  }
  if (status === 'not_played') {
    return { text: 'Mostrado sin voz automática', tone: 'neutral', detail: 'La app mostró la respuesta con la voz automática '
      + 'desactivada, por ejemplo por el lector de pantalla. No se reprodujo ni se interrumpió, y no consta que se leyera.' };
  }
  // Una app anterior recibe la respuesta pero no manda recibo: no es voz desactivada, ni reproducción, ni lectura.
  if (status === 'legacy_unconfirmed') {
    return { text: 'App anterior, reproducción sin confirmar', tone: 'unknown', detail: 'La respuesta se ofreció a una '
      + 'versión anterior de la app, que no confirma la reproducción ni la lectura. No consta si sonó, se interrumpió o se leyó; '
      + 'no equivale a voz desactivada ni a 0 s. En el contexto del agente figura como respuesta ofrecida sin confirmar.' };
  }
  if (status === 'completed') {
    if (heard === null) {
      return { text: 'Reproducción confirmada, duración sin medir', tone: 'ok',
        detail: 'La app confirmó que la reproducción terminó, pero no midió cuánto sonó. No equivale a 0 s.' };
    }
    if (heardMs === 0) return { text: 'Sin voz reproducida', tone: 'neutral', detail: 'El recibo cerró sin voz reproducida.' };
    // El servidor guarda la duración del mismo recibo completo, así que suele ser igual a lo reproducido: no se repite.
    const of = durationMs && durationMs !== heardMs ? ` de ${formatSeconds(durationMs)}` : '';
    return { text: `Reproducido ${heard}${of} s`, tone: 'ok', detail: `La app midió ${heard}${of} s reproducidos.` };
  }
  if (status === 'interrupted') {
    return heard === null
      ? { text: 'Interrumpido, duración sin medir', tone: 'warn', detail: 'La reproducción se interrumpió y la app no midió cuánto sonó. No equivale a 0 s.' }
      : { text: `Interrumpido a los ${heard} s`, tone: 'warn', detail: `La reproducción se interrumpió a los ${heard} s medidos.` };
  }
  return { text: `Recibo no reconocido: ${status}`, tone: 'unknown', detail: 'El servidor envió un estado de reproducción que esta versión no conoce.' };
}

export const turnPlayback = (turn: Pick<AgentOpsTurn, 'playback_status' | 'heard_ms' | 'audio_duration_ms'>): Playback =>
  describePlayback({ status: turn.playback_status, heardMs: turn.heard_ms, durationMs: turn.audio_duration_ms });

/**
 * Recibo de una entrega en voz. No guarda el estado del turno: un cierre con 0 s puede ser «mostrado sin voz»,
 * así que dice «Sin voz reproducida» y el turno de la entrega lo precisa.
 */
export function deliveryPlayback(delivery: Pick<AgentOpsDelivery, 'status' | 'heard_ms'>): Playback {
  const settled = delivery.status === 'completed' || delivery.status === 'interrupted';
  return describePlayback({ status: settled ? delivery.status : 'pending', heardMs: delivery.heard_ms, durationMs: null });
}
