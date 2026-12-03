import { AssistantHttpError, readAgentEvents, type AgentTransport } from './assistant-stream';
import type { AgentEvent } from '@mundoazul/shared';

const headersFor = (transport: AgentTransport) => ({ accept: 'text/event-stream', ...(transport.cookie ? { cookie: transport.cookie } : {}) });
export async function* reenterAgent(transport: AgentTransport, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const response = await transport.fetcher(`${transport.baseUrl.replace(/\/$/, '')}/api/agent/reentry`, {
    method: 'POST', headers: { ...headersFor(transport), 'content-type': 'application/json' }, body: '{}',
    credentials: transport.web ? 'include' : 'omit', signal,
  });
  yield* readAgentEvents(response, signal);
}

/** Long-lived readiness channel. No generated text, history, user speech or automatic model calls in this transport. */
export async function* watchAgentBackground(transport: AgentTransport, signal: AbortSignal): AsyncGenerator<void> {
  const response = await transport.fetcher(`${transport.baseUrl.replace(/\/$/, '')}/api/agent/events/stream`, {
    method: 'GET', headers: headersFor(transport), credentials: transport.web ? 'include' : 'omit', signal,
  });
  if (!response.ok) throw new AssistantHttpError(response.status);
  if (!response.body) throw new Error('missing_background_stream');
  const reader = response.body.getReader(), decoder = new TextDecoder();
  const cancel = () => { void reader.cancel().catch(() => {}); }; signal.addEventListener('abort', cancel, { once: true });
  let buffer = '';
  try {
    while (!signal.aborted) {
      const chunk = await reader.read(); if (chunk.done) return;
      buffer += decoder.decode(chunk.value, { stream: true }).replace(/\r/g, '');
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        if (end > 4096) throw new Error('background_frame_too_large');
        const frame = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (!frame || frame.startsWith(':')) continue;
        if (!frame.startsWith('data: ')) throw new Error('invalid_background_frame');
        const value: unknown = JSON.parse(frame.slice(6));
        if (!value || typeof value !== 'object' || !('type' in value) || !['ready', 'ping', 'unavailable'].includes(String(value.type))) throw new Error('invalid_background_frame');
        if (value.type === 'unavailable') throw new Error('background_unavailable');
        if (value.type === 'ready' && !signal.aborted) yield;
      }
      if (buffer.length > 4096) throw new Error('background_frame_too_large');
    }
  } finally { signal.removeEventListener('abort', cancel); await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
