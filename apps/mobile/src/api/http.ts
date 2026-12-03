import { Platform } from 'react-native';
import { API_URL, authClient } from './auth-client';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Llama a la API de MundoAzul con la cookie de sesión guardada en el celular. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal; sessionId?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json','x-mundoazul-avatar':'4' };
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  if (init.sessionId) headers['x-mundoazul-session'] = init.sessionId;
  if (Platform.OS !== 'web') {
    const cookie = await authClient.getCookie();
    if (cookie) headers.cookie = cookie;
  }

  const res = await fetch(`${API_URL}/api${path}`, {
    method: init.method ?? 'GET',
    headers,
    credentials: Platform.OS === 'web' ? 'include' : 'omit',
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    ...(init.signal ? { signal: init.signal } : {}),
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { message?: string; code?: unknown } | null;
    const code = typeof data?.code === 'string' && /^[a-z_]{1,64}$/.test(data.code) ? data.code : undefined;
    throw new ApiError(res.status, data?.message ?? 'Algo salió mal. Intenta otra vez.', code);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
