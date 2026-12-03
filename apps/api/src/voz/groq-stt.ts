/** Transcripción de un turno activado. No almacena PCM ni texto ni reintenta pagos. */
export type Transcribe = (pcm: Uint8Array, signal: AbortSignal) => Promise<string>;
type Transport = (url: string, init: RequestInit) => Promise<Response>;
export const MAX_PCM_BYTES = 480_000;
export function pcmHasSpeech(pcm: Uint8Array): boolean {
  if (pcm.byteLength < 3200 || pcm.byteLength > MAX_PCM_BYTES || pcm.byteLength % 2) throw new Error('invalid-audio');
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let energy = 0;
  for (let i = 0; i < pcm.byteLength; i += 2) energy += view.getInt16(i, true) ** 2;
  return Math.sqrt(energy / (pcm.byteLength / 2)) >= 80;
}

export function pcmWave(pcm: Uint8Array): Uint8Array<ArrayBuffer> {
  const wave = new Uint8Array(44 + pcm.byteLength);
  const view = new DataView(wave.buffer);
  const ascii = (at: number, text: string) => { for (let i = 0; i < text.length; i++) wave[at + i] = text.charCodeAt(i); };
  ascii(0, 'RIFF'); view.setUint32(4, 36 + pcm.byteLength, true); ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 16_000, true); view.setUint32(28, 32_000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(36, 'data'); view.setUint32(40, pcm.byteLength, true); wave.set(pcm, 44);
  return wave;
}

export function groqTranscriber(apiKey: string, transport: Transport = fetch,
  options: { model?: string; language?: 'es' | 'en' | 'auto'; baseUrl?: string } = {}): Transcribe {
  return async (pcm, parent) => {
    parent.throwIfAborted();
    if (!pcmHasSpeech(pcm)) return '';
    const signal = AbortSignal.any([parent, AbortSignal.timeout(8000)]);
    try {
      const form = new FormData();
      form.set('file', new Blob([pcmWave(pcm)], { type: 'audio/wav' }), 'turn.wav');
      form.set('model', options.model ?? 'whisper-large-v3-turbo');
      if (options.language !== 'auto') form.set('language', options.language ?? 'es');
      form.set('response_format', 'verbose_json');
      form.set('temperature', '0');
      const response = await transport(`${options.baseUrl ?? 'https://api.groq.com/openai/v1'}/audio/transcriptions`, {
        method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal, redirect: 'error',
      });
      if (!response.ok || !response.body) { await response.body?.cancel(); throw new Error(); }
      const reader = response.body.getReader();
      const parts: Uint8Array[] = [];
      let length = 0;
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          length += part.value.byteLength;
          if (length > 16_384) throw new Error();
          parts.push(part.value);
        }
      } finally { await reader.cancel().catch(() => undefined); }
      signal.throwIfAborted();
      const value: unknown = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (!value || typeof value !== 'object' || !('text' in value) || typeof value.text !== 'string' || value.text.length > 4000) throw new Error();
      if ('segments' in value && Array.isArray(value.segments) && value.segments.length > 0 &&
        value.segments.every((s: unknown) => s && typeof s === 'object' && 'no_speech_prob' in s &&
          typeof s.no_speech_prob === 'number' && s.no_speech_prob > 0.8)) return '';
      return value.text.trim().slice(0, 500);
    } catch {
      // Ni la respuesta HTTP ni el error crudo del proveedor se incorporan al error público.
      throw new Error('transcription-unavailable');
    }
  };
}
