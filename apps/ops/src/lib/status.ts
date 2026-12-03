import type { AgentOpsActivity, AgentOpsDelivery, AgentOpsJob, AgentOpsTrace, AgentOpsTurn } from '@mundoazul/shared';

// Un único vocabulario de estado. El tono acompaña al texto; nunca lo reemplaza.
export type Tone = 'ok' | 'error' | 'neutral' | 'info' | 'warn' | 'unknown';
export interface StatusLabel { label: string; tone: Tone }

const unrecognized = (raw: string): StatusLabel => ({ label: `Estado no reconocido: ${raw}`, tone: 'unknown' });
const lookup = <K extends string>(table: Record<K, StatusLabel>, raw: string): StatusLabel =>
  Object.hasOwn(table, raw) ? table[raw as K] : unrecognized(raw);

const turn: Record<AgentOpsTurn['status'], StatusLabel> = {
  active: { label: 'En curso', tone: 'info' },
  completed: { label: 'Completado', tone: 'ok' },
  superseded: { label: 'Reemplazado', tone: 'neutral' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
  failed: { label: 'Falló', tone: 'error' },
};

const activity: Record<AgentOpsActivity['status'], StatusLabel> = {
  admitted: { label: 'Admitida, sin resultado', tone: 'info' },
  completed: { label: 'Completada', tone: 'ok' },
  failed: { label: 'Falló', tone: 'error' },
  unknown: { label: 'Resultado desconocido, no se repitió', tone: 'unknown' },
};

const job: Record<AgentOpsJob['status'], StatusLabel> = {
  accepted: { label: 'Aceptado', tone: 'info' },
  running: { label: 'En curso', tone: 'info' },
  completed: { label: 'Completado', tone: 'ok' },
  failed: { label: 'Falló', tone: 'error' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
  unknown: { label: 'Resultado desconocido', tone: 'unknown' },
  expired: { label: 'Caducó', tone: 'neutral' },
};

const delivery: Record<AgentOpsDelivery['status'], StatusLabel> = {
  pending: { label: 'Pendiente', tone: 'neutral' },
  reserved: { label: 'Reservada', tone: 'info' },
  started: { label: 'Iniciada', tone: 'info' },
  completed: { label: 'Entregada', tone: 'ok' },
  interrupted: { label: 'Interrumpida', tone: 'warn' },
  expired: { label: 'Caducó', tone: 'neutral' },
};

const payload: Record<AgentOpsTrace['payload_state'], StatusLabel> = {
  recorded: { label: 'Registrada', tone: 'ok' },
  expired: { label: 'Caducó (24 h)', tone: 'neutral' },
  unavailable: { label: 'No registrada', tone: 'unknown' },
};

const attempt: Record<'admitted' | 'completed' | 'failed' | 'unknown', StatusLabel> = {
  admitted: { label: 'Admitido, sin resultado', tone: 'info' },
  completed: { label: 'Completado', tone: 'ok' },
  failed: { label: 'Falló', tone: 'error' },
  unknown: { label: 'Resultado desconocido', tone: 'unknown' },
};

/** Operación de un intento de proveedor (= rol del agente). */
export const OPERATION: Record<string, string> = {
  conversation: 'Conversación', curator: 'Curador de recuerdos', checkpoint: 'Resumen de contexto',
  avatar: 'Miniyó (fotos)', stt: 'Dictado', tts: 'Voz',
};
export const operationLabel = (raw: string): string => OPERATION[raw] ?? raw;

export const turnStatus = (raw: string) => lookup(turn, raw);
export const activityStatus = (raw: string) => lookup(activity, raw);
export const jobStatus = (raw: string) => lookup(job, raw);
export const deliveryStatus = (raw: string) => lookup(delivery, raw);
export const payloadStatus = (raw: string) => lookup(payload, raw);
export const attemptStatus = (raw: string) => lookup(attempt, raw);
export const credentialStatus = (available: boolean | undefined): StatusLabel =>
  (available ? { label: 'Disponible', tone: 'ok' } : { label: 'No disponible', tone: 'error' });

/** Qué significa el código de un trabajo según su estado: no todo código es un fallo final. */
export const JOB_CODE_TITLE: Partial<Record<AgentOpsJob['status'], string>> = {
  failed: 'Falló', unknown: 'Resultado desconocido · no se repite solo',
  accepted: 'Falló un intento anterior', running: 'Falló un intento anterior',
};

export const SURFACE: Record<AgentOpsTurn['surface'], string> = { app: 'App', companion: 'Compañía', internal: 'Interno' };
export const CHANNEL: Record<AgentOpsDelivery['channel'], string> = { app_card: 'Tarjeta en la app', avatar_speech: 'Voz del avatar' };
export const JOB_KIND: Record<AgentOpsJob['kind'], string> = {
  'checkpoint.compact': 'Resumen de contexto', 'memory.curate': 'Curador de recuerdos', 'assistant.prepare': 'Preparación',
};

/** Resumen de una línea para un grupo de llamadas: «2 herramientas · 1 desconocida». */
export function activitySummary(activities: readonly Pick<AgentOpsActivity, 'status'>[]): string {
  if (activities.length === 0) return 'Sin herramientas';
  const parts = [`${activities.length} ${activities.length === 1 ? 'herramienta' : 'herramientas'}`];
  const failed = activities.filter(item => item.status === 'failed').length;
  const unknown = activities.filter(item => item.status === 'unknown').length;
  const pending = activities.filter(item => item.status === 'admitted').length;
  if (failed) parts.push(`${failed} ${failed === 1 ? 'falló' : 'fallaron'}`);
  if (unknown) parts.push(`${unknown} ${unknown === 1 ? 'desconocida' : 'desconocidas'}`);
  if (pending) parts.push(`${pending} sin resultado`);
  return parts.join(' · ');
}
