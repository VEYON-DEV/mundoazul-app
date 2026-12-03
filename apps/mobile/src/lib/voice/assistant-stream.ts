import { assistantEventSchema, agentEventSchema, type AgentEvent, type AgentTurnRequest, type AssistantEvent, type AssistantRequest } from '@mundoazul/shared';
import type { SpeechFetch } from './speech-source';

export class AssistantHttpError extends Error {
  constructor(readonly status: number) { super('No pude conectar con tu compañero.'); }
}

export const legacyAssistantText = (input: AssistantRequest): string =>
  input.interruption ? input.text.replace(/^\[INTERRUPCIÓN\]\s*/, '') : input.text;

/** Decodifica frames SSE por bytes; nunca acumula toda la respuesta del agente. */
export async function* readAssistantEvents(response: Response, signal: AbortSignal): AsyncGenerator<AssistantEvent> {
  yield* readEvents(response, signal, value => assistantEventSchema.parse(value));
}
export async function* readAgentEvents(response: Response, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* readEvents(response, signal, value => agentEventSchema.parse(value));
}
async function* readEvents<T extends { type: string }>(response: Response, signal: AbortSignal, parse: (value: unknown) => T): AsyncGenerator<T> {
  if (!response.ok) throw new AssistantHttpError(response.status);
  if (!response.body) throw new Error('El servidor no entregó la respuesta.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  let buffer = '';
  let total = 0;
  let complete = false;
  try {
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (chunk.done) break;
      total += chunk.value.length;
      if (total > 512_000) throw new Error('La respuesta superó el límite.');
      buffer += decoder.decode(chunk.value, { stream: true }).replace(/\r/g, '');
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        if (end > 16_000) throw new Error('La respuesta no tiene un formato válido.');
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (!frame || frame.startsWith(':')) continue;
        if (!frame.startsWith('data: ')) throw new Error('Evento de respuesta inválido.');
        const event = parse(JSON.parse(frame.slice(6)));
        if (signal.aborted) return;
        yield event;
        if (event.type === 'done' || event.type === 'error') { complete = true; return; }
      }
      if (buffer.length > 16_000) throw new Error('La respuesta no tiene un formato válido.');
    }
    if (!signal.aborted && !complete) throw new Error('La respuesta se interrumpió.');
  } finally {
    signal.removeEventListener('abort', cancel);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export interface AgentTransport { baseUrl: string; fetcher: SpeechFetch; cookie?: string; web: boolean;screenGuidance?:1;screenVision?:1;notebookViews?:1;therapy?:1;camera?:1;
  /** La API sabe pedir que se encienda Acompañarme y leer qué guía (companionGoal). */ companionStart?:1;
  /** Acompañando, la API puede pedir abrir una app (app_open) y leer su recibo. */ appLaunch?:1;
  /** Y sabe recibir el turno que inicia la app al salir de MundoAzul con una meta (trigger companion_start). */ companionIntro?:1;
  /** Acompañando sin imagen, sabe recibir por qué (screenUnavailable) para que tu personaje diga qué activar. */ screenStatus?:1;sessionId?:string }
/** Only a route-level 404 permits legacy fallback. A started or failed agent turn is never regenerated. */
export async function* streamAgentTurn(input: AgentTurnRequest, legacy: AssistantRequest, transport: AgentTransport,
  signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'text/event-stream' };
  if (transport.cookie) headers.cookie = transport.cookie;
  if(transport.sessionId)headers['x-mundoazul-session']=transport.sessionId;
  const response = await transport.fetcher(`${transport.baseUrl.replace(/\/$/, '')}/api/agent/turns`, {
    method: 'POST', headers, credentials: transport.web ? 'include' : 'omit', body: JSON.stringify(input), signal,
  });
  if (response.status === 404 && !signal.aborted) {
    // A deployment fallback must not reintroduce retired personal context from transient client history.
    await response.body?.cancel(); yield* streamAssistant({text:legacyAssistantText(legacy),history:[],...(legacy.screen?{screen:legacy.screen}:{})}, transport, signal); return;
  }
  for await (const event of readAgentEvents(response, signal)) {
    if (input.surface === 'companion' && event.type === 'action') throw new Error('GUIDANCE_ONLY');
    yield event;
  }
}

export type AgentReceiptResult = 'accepted' | 'discarded' | 'unknown';
export const rejectedObservation = (status: number): boolean => [400,401,403,404,409,410,422].includes(status);
export async function agentReceipt(path: string, body: unknown, transport: AgentTransport): Promise<AgentReceiptResult> {
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json' };
  if (transport.cookie) headers.cookie = transport.cookie;
  if(transport.sessionId)headers['x-mundoazul-session']=transport.sessionId;
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 2000);
  try {
    const response = await transport.fetcher(`${transport.baseUrl.replace(/\/$/, '')}/api/agent/${path}`, {
      method: 'POST', headers, body: JSON.stringify(body), credentials: transport.web ? 'include' : 'omit', signal: abort.signal,
    });
    await response.body?.cancel();
    return response.ok ? 'accepted' : rejectedObservation(response.status) ? 'discarded' : 'unknown';
  } catch { return 'unknown'; } finally { clearTimeout(timer); }
}

export async function* streamAssistant(
  input: AssistantRequest,
  transport: { baseUrl: string; fetcher: SpeechFetch; cookie?: string; web: boolean },
  signal: AbortSignal,
): AsyncGenerator<AssistantEvent> {
  if (signal.aborted) return;
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'text/event-stream' };
  if (transport.cookie) headers.cookie = transport.cookie;
  const response = await transport.fetcher(`${transport.baseUrl.replace(/\/$/, '')}/api/asistente/stream`, {
    method: 'POST', headers, credentials: transport.web ? 'include' : 'omit',
    body: JSON.stringify(input), signal,
  });
  for await (const event of readAssistantEvents(response, signal)) {
    if (input.screen?.startsWith('companion:') && event.type === 'action') throw new Error('GUIDANCE_ONLY');
    yield event;
  }
}
