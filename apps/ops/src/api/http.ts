import type { AgentOpsError } from '@mundoazul/shared';

// Origen de la API: vacío significa mismo origen (en desarrollo, el proxy de Vite atiende /api).
const ORIGIN = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/+$/, '');

export type FailureKind = 'unauthorized' | 'forbidden' | 'not_found' | 'not_ported' | 'conflict' | 'invalid'
  | 'busy' | 'unavailable' | 'network' | 'server';

/** Error HTTP ya clasificado; `message` es texto seguro para mostrar. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly kind: FailureKind, message: string, readonly code: string,
    readonly current?: { revision: number; digest: string }) {
    super(message);
  }
}

export const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';

/** Cualquier fallo como ApiError, para mostrarlo siempre con el mismo componente. */
export const toApiError = (error: unknown, message = 'No se pudo leer la respuesta.'): ApiError =>
  error instanceof ApiError ? error : new ApiError(0, 'server', message, 'client');

const kindFor = (status: number, code: string | undefined): FailureKind => {
  if (status === 0) return 'network';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404 || status === 501) return code === 'not_found' ? 'not_found' : 'not_ported';
  if (status === 409) return 'conflict';
  if (status === 400 || status === 422) return 'invalid';
  if (status === 429) return 'busy';
  if (status === 503) return 'unavailable';
  return 'server';
};

const fallbackMessage: Record<FailureKind, string> = {
  unauthorized: 'Tu sesión terminó. Vuelve a entrar.',
  forbidden: 'Esta cuenta no tiene acceso a esta operación.',
  not_found: 'No se encontró ese registro.',
  not_ported: 'Aún no disponible en este servidor.',
  conflict: 'El estado cambió. Actualiza y vuelve a intentarlo.',
  invalid: 'Revisa los datos de la solicitud.',
  busy: 'Hay demasiadas solicitudes. Intenta en un momento.',
  unavailable: 'El servicio no está disponible ahora.',
  network: 'No hay conexión con el servidor.',
  server: 'No se pudo completar la operación.',
};

export function apiError(status: number, body: unknown): ApiError {
  const data = (typeof body === 'object' && body !== null ? body : {}) as Partial<AgentOpsError>;
  const code = typeof data.code === 'string' ? data.code : undefined;
  const kind = kindFor(status, code);
  const message = typeof data.message === 'string' && data.message.trim() ? data.message : fallbackMessage[kind];
  const current = data.current && typeof data.current.revision === 'number' && typeof data.current.digest === 'string'
    ? { revision: data.current.revision, digest: data.current.digest } : undefined;
  return new ApiError(status, kind, message, code ?? kind, current);
}

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();
const fixtureListeners = new Set<Listener>();
let fixtureSeen = false;

/** Avisa cuando una petición autenticada recibe 401 durante el uso. */
export function onUnauthorized(listener: Listener): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

/** El adaptador simulado de desarrollo marca cada respuesta; la interfaz lo muestra siempre. */
export function onFixture(listener: Listener): () => void {
  fixtureListeners.add(listener);
  if (fixtureSeen) listener();
  return () => fixtureListeners.delete(listener);
}

export interface RequestOptions { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; signal?: AbortSignal; quiet401?: boolean }

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, quiet401 = false } = options;
  let response: Response;
  try {
    response = await fetch(`${ORIGIN}${path}`, {
      method, signal, credentials: 'include', cache: 'no-store',
      headers: body === undefined ? { accept: 'application/json' } : { accept: 'application/json', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (isAbort(error)) throw error;
    throw apiError(0, null);
  }
  if (response.headers.get('x-ops-fixture') === '1' && !fixtureSeen) {
    fixtureSeen = true;
    fixtureListeners.forEach(listener => listener());
  }
  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try { parsed = JSON.parse(text); } catch { parsed = null; }
  }
  if (!response.ok) {
    const error = apiError(response.status, parsed);
    if (error.kind === 'unauthorized' && !quiet401) unauthorizedListeners.forEach(listener => listener());
    throw error;
  }
  return parsed as T;
}
