import type { VoicePersona } from '@mundoazul/shared';
import { expressiveSpeech } from './speech-style';

export interface SpeechSource {
  origin?: 'local' | 'remote';
  uri: string;
  headers?: Record<string, string>;
  close: () => Promise<void>;
}

export type SpeechFetch = (url: string, init: RequestInit) => Promise<Response>;

interface Transport {
  baseUrl: string;
  fetcher: SpeechFetch;
  cookie?: string;
  web: boolean;
  voice?: VoicePersona;
  turnId?: string;
}

/** Solo prepara una dirección; la descarga la hace el reproductor progresivo. */
export async function createSpeechSource(text: string, signal: AbortSignal, transport: Transport): Promise<SpeechSource> {
  const base = `${transport.baseUrl.replace(/\/$/, '')}/api/voz/streams`;
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json' };
  if (transport.cookie) headers.cookie = transport.cookie;
  const credentials = transport.web ? 'include' : 'omit';
  if (signal.aborted) throw new Error('Reproducción cancelada.');
  const voice = transport.voice ?? 'predeterminada';
  const response = await transport.fetcher(base, { method: 'POST', headers, credentials,
    body: JSON.stringify({ text: expressiveSpeech(text), voice, ...(transport.turnId ? { turnId: transport.turnId } : {}) }), signal });
  if (!response.ok) throw new Error(`Voz no disponible (${response.status}).`);
  const data = await response.json() as { id?: unknown; voice?: unknown };
  if (typeof data.id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(data.id)) {
    throw new Error('Dirección de audio no válida.');
  }
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    const cancel = new AbortController();
    const timeout = setTimeout(() => cancel.abort(), 1500);
    try {
      const cancelHeaders: Record<string, string> = { accept: 'application/json' };
      if (transport.cookie) cancelHeaders.cookie = transport.cookie;
      await transport.fetcher(`${base}/${data.id}`, { method: 'DELETE', headers: cancelHeaders, credentials, signal: cancel.signal });
    } catch {
      // La sesión también expira en el servidor si la red no permite cancelarla.
    } finally {
      clearTimeout(timeout);
    }
  };
  if (voice !== 'predeterminada' && data.voice !== voice) {
    await close();
    throw new Error('Esta API todavía no tiene la voz elegida.');
  }
  if (signal.aborted) {
    await close();
    throw new Error('Reproducción cancelada.');
  }
  return {
    uri: `${base}/${data.id}/audio.mp3`,
    ...(transport.cookie ? { headers: { cookie: transport.cookie } } : {}),
    close,
  };
}
