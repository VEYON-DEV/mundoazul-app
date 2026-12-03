import { describe, expect, it, vi } from 'vitest';
import { legacyAssistantText, readAssistantEvents, streamAssistant } from '../src/lib/voice/assistant-stream';
import type { SpeechFetch } from '../src/lib/voice/speech-source';

async function collect(stream: AsyncIterable<unknown>) {
  const events = [];
  for await (const event of stream) events.push(event);
  return events;
}

describe('stream autenticado del compañero', () => {
  it('la guía externa rechaza navegación incluso si el servidor intenta enviarla', async () => {
    const fetcher = vi.fn<SpeechFetch>(async () => new Response('data: {"type":"action","id":"old","target":{"kind":"activity","activityId":"rutina"}}\n\ndata: {"type":"done"}\n\n'));
    const stream = streamAssistant({ text: 'Ayúdame', history: [], screen: 'companion:whatsapp' },
      { baseUrl: 'https://api.test', fetcher, web: false }, new AbortController().signal);
    await expect(collect(stream)).rejects.toThrow('GUIDANCE_ONLY');
  });
  it('la compatibilidad antigua elimina solo nuestra marca de interrupción, no texto literal de la persona', () => {
    expect(legacyAssistantText({ text: '[INTERRUPCIÓN] Mejor sentado', history: [], interruption: { generated: 'Vamos', completedSpeech: '', actions: [] } })).toBe('Mejor sentado');
    expect(legacyAssistantText({ text: '[INTERRUPCIÓN] Es mi texto', history: [] })).toBe('[INTERRUPCIÓN] Es mi texto');
  });
  it('entrega parciales antes de recibir el final y conserva UTF-8 por fragmentos', async () => {
    const encoder = new TextEncoder();
    const text = 'data: {"type":"text","delta":"¿Qué hacemos?"}\n\ndata: {"type":"done"}\n\n';
    const bytes = encoder.encode(text);
    const body = new ReadableStream<Uint8Array>({ start(c) { for (const byte of bytes) c.enqueue(new Uint8Array([byte])); c.close(); } });
    expect(await collect(readAssistantEvents(new Response(body), new AbortController().signal))).toEqual([
      { type: 'text', delta: '¿Qué hacemos?' }, { type: 'done' },
    ]);
  });

  it('cancelar libera una lectura que está esperando y no admite una navegación tardía', async () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({ cancel });
    const controller = new AbortController();
    const events = readAssistantEvents(new Response(body), controller.signal);
    const pending = events.next();
    controller.abort();
    expect((await pending).done).toBe(true);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('rechaza destinos inventados y un cierre sin evento final', async () => {
    const invalid = new Response('data: {"type":"action","id":"a","target":{"kind":"screen","screen":"https://foreign.test"}}\n\n');
    await expect(collect(readAssistantEvents(invalid, new AbortController().signal))).rejects.toThrow();
    await expect(collect(readAssistantEvents(new Response(''), new AbortController().signal))).rejects.toThrow('interrumpió');
  });

  it('usa POST con cookie, abort y texto en el cuerpo, nunca en la URL', async () => {
    const fetcher = vi.fn<SpeechFetch>(async () => new Response('data: {"type":"done"}\n\n'));
    const signal = new AbortController().signal;
    await collect(streamAssistant({ text: 'Quiero hacer ejercicio', history: [] }, { baseUrl: 'https://api.test', fetcher, cookie: 'session=test', web: false }, signal));
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.test/api/asistente/stream');
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', signal, headers: { cookie: 'session=test' } });
  });
});
