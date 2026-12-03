/*
 * Llamada a Fish Audio (texto → MP3). Nunca se registran la clave, el texto ni
 * el cuerpo de error del proveedor: solo el código HTTP.
 */

export type Synthesize = (text: string, signal: AbortSignal, voiceId?: string) => Promise<Buffer>;
export type SynthesizeStream = (text: string, signal: AbortSignal, voiceId?: string) => Promise<AsyncIterable<Uint8Array>>;

/** Un audio de 400 caracteres a 64 kbps pesa ~250 KB; esto es un tope de seguridad. */
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

export class UpstreamError extends Error {
  constructor(readonly status: number) {
    super(`Fish Audio respondió ${status}`);
  }
}

export function fishAudio({ apiKey, model, voiceId }: { apiKey: string; model: string; voiceId: string }): Synthesize {
  const stream = fishAudioStream({ apiKey, model, voiceId });
  return async (text, signal, selectedVoice) => {
    const chunks: Uint8Array[] = [];
    for await (const chunk of await stream(text, signal, selectedVoice)) chunks.push(chunk);
    return Buffer.concat(chunks);
  };
}

/** HTTP entrega MP3 por chunks; el consumidor decide cuándo reproducirlos. */
export function fishAudioStream({ apiKey, model, voiceId }: { apiKey: string; model: string; voiceId: string }): SynthesizeStream {
  return async (text, signal, selectedVoice) => {
    const res = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST',
      signal,
      redirect: 'error',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', model },
      body: JSON.stringify({
        text,
        reference_id: selectedVoice ?? voiceId,
        format: 'mp3',
        mp3_bitrate: 64, // voz clara y archivos chicos para datos móviles
        latency: 'balanced', // menos espera hasta el primer audio
      }),
    });
    if (!res.ok || !res.body) {
      await res.body?.cancel().catch(() => {});
      throw new UpstreamError(res.status);
    }
    return (async function* () {
      const reader = res.body!.getReader();
      const cancel = () => { void reader.cancel().catch(() => {}); };
      signal.addEventListener('abort', cancel, { once: true });
      let size = 0;
      try {
        signal.throwIfAborted();
        for (;;) {
          const part = await reader.read();
          signal.throwIfAborted();
          if (part.done) break;
          size += part.value.byteLength;
          if (size > MAX_AUDIO_BYTES) throw new UpstreamError(413);
          if (part.value.byteLength) yield part.value;
        }
        if (size === 0) throw new UpstreamError(204);
      } finally {
        signal.removeEventListener('abort', cancel);
        await reader.cancel().catch(() => {});
      }
    })();
  };
}
