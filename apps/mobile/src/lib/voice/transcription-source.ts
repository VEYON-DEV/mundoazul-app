import { api } from '../../api/http';
import type { TranscriptionTransport } from './groq-dictation';

/** Solo habla con nuestra API autenticada. La clave Groq nunca viaja al teléfono. */
export const transcriptionTransport: TranscriptionTransport = {
  async create() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try { return await api<{ id: string }>('/voz/transcripciones', { method: 'POST', signal: controller.signal }); }
    finally { clearTimeout(timer); }
  },
  async transcribe(id, snapshot, sequence, final, signal) {
    const timeout = new AbortController();
    const abort = () => timeout.abort();
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    const timer = setTimeout(abort, 12_000);
    try {
      const result = await api<{ text: string; sequence: number; final: boolean }>(`/voz/transcripciones/${id}`, {
        method: 'POST', body: { audio: snapshot.audio, sequence, final }, signal: timeout.signal,
      });
      if (signal.aborted || result.sequence !== sequence || result.final !== final || typeof result.text !== 'string' || result.text.length > 500) throw new Error('transcription-stale');
      return result.text;
    } finally { clearTimeout(timer); signal.removeEventListener('abort', abort); }
  },
  async cancel(id) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try { return await api<void>(`/voz/transcripciones/${id}`, { method: 'DELETE', signal: controller.signal }); }
    finally { clearTimeout(timer); }
  },
};
