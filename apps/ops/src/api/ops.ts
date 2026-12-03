import type {
  AgentConfiguration, AgentOpsActivity, AgentOpsBackground, AgentOpsContactDetail, AgentOpsContactPage, AgentOpsCosts,
  AgentOpsMe, AgentOpsMemoryResponse, AgentOpsProbeRequest, AgentOpsProbeResponse, AgentOpsRestore, AgentOpsRuntimeVersion,
  AgentOpsTool, AgentOpsTrace, AgentOpsTurnDetail, AgentOpsVoice, AgentRuntimeResponse, AgentRuntimeSnapshot,
} from '@mundoazul/shared';
import { request } from './http';

// Contrato de POST /api/ops/contacts/:userId/memory/retry (aún no está en @mundoazul/shared).
export interface MemoryRetryRequest { expected_revision: number; reason: string; acknowledge_cost: true }
/** 201: el trabajo quedó en cola. No significa que el resumen se haya completado. */
export interface MemoryRetryAccepted { id: string; alias: string; status: 'accepted' }

const id = encodeURIComponent;
const ops = (path: string) => `/api/ops${path}`;

export const opsApi = {
  me: (signal?: AbortSignal) => request<AgentOpsMe>(ops('/me'), { signal, quiet401: true }),
  contacts: (query: { q: string; before: string | null }, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (query.q.trim()) params.set('q', query.q.trim());
    if (query.before) params.set('before', query.before);
    const search = params.toString();
    return request<AgentOpsContactPage>(ops(`/contacts${search ? `?${search}` : ''}`), { signal });
  },
  contact: (userId: string, before: number | null, signal?: AbortSignal) =>
    request<AgentOpsContactDetail>(ops(`/contacts/${id(userId)}${before === null ? '' : `?before=${before}`}`), { signal }),
  turn: (userId: string, turnId: string, signal?: AbortSignal) =>
    request<AgentOpsTurnDetail>(ops(`/contacts/${id(userId)}/turns/${id(turnId)}`), { signal }),
  trace: (userId: string, eventId: string, signal?: AbortSignal) =>
    request<AgentOpsTrace>(ops(`/contacts/${id(userId)}/trace/${id(eventId)}`), { signal }),
  activity: (userId: string, activityId: string, signal?: AbortSignal) =>
    request<AgentOpsActivity>(ops(`/contacts/${id(userId)}/activity/${id(activityId)}`), { signal }),
  memory: (userId: string, signal?: AbortSignal) => request<AgentOpsMemoryResponse>(ops(`/contacts/${id(userId)}/memory`), { signal }),
  /** Reintento explícito y auditado; se envía una sola vez, sin reintentos automáticos. */
  retryMemory: (userId: string, body: MemoryRetryRequest) =>
    request<MemoryRetryAccepted>(ops(`/contacts/${id(userId)}/memory/retry`), { method: 'POST', body }),
  background: (userId: string, signal?: AbortSignal) => request<AgentOpsBackground>(ops(`/contacts/${id(userId)}/background`), { signal }),
  costs: (userId: string, signal?: AbortSignal) => request<AgentOpsCosts>(ops(`/contacts/${id(userId)}/costs`), { signal }),
  configuration: (signal?: AbortSignal) => request<AgentRuntimeResponse>(ops('/configuration'), { signal }),
  saveConfiguration: (body: { configuration: AgentConfiguration; expected_digest: string; reason: string }) =>
    request<AgentRuntimeSnapshot>(ops('/configuration'), { method: 'PUT', body }),
  history: (signal?: AbortSignal) => request<AgentOpsRuntimeVersion[]>(ops('/configuration/history'), { signal }),
  byDigest: (digest: string, signal?: AbortSignal) =>
    request<AgentRuntimeResponse>(ops(`/configuration/by-digest/${id(digest)}`), { signal }),
  restore: (body: AgentOpsRestore) => request<AgentRuntimeSnapshot>(ops('/configuration/restore'), { method: 'POST', body }),
  tools: (signal?: AbortSignal) => request<AgentOpsTool[]>(ops('/tools'), { signal }),
  voices: (signal?: AbortSignal) => request<{ voices: AgentOpsVoice[] }>(ops('/voices'), { signal }),
  probe: (body: AgentOpsProbeRequest, signal?: AbortSignal) =>
    request<AgentOpsProbeResponse>(ops('/models/probe'), { method: 'POST', body, signal }),
};

export const authApi = {
  signIn: (email: string, password: string) =>
    request<unknown>('/api/auth/sign-in/email', { method: 'POST', body: { email, password, rememberMe: true }, quiet401: true }),
  signOut: () => request<unknown>('/api/auth/sign-out', { method: 'POST', body: {}, quiet401: true }),
};
