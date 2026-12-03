import { describe, expect, it, vi } from 'vitest';
import { AgentPlaybackLedger } from '../src/lib/voice/agent-playback';
import { readAgentEvents, streamAgentTurn } from '../src/lib/voice/assistant-stream';
import type { AgentEvent, AgentTurnRequest } from '@mundoazul/shared';
import type { SpeechFetch } from '../src/lib/voice/speech-source';

const metadata: Extract<AgentEvent, { type: 'turn' }> = { type: 'turn', created: true, status: 'active',
  turnId: '12345678-1234-4234-8234-123456789abc', conversationId: '12345678-1234-4234-8234-123456789abd', generation: 1, runtimeDigest: 'a'.repeat(64) };
const input: AgentTurnRequest = { clientTurnId: metadata.turnId, text: 'Hola', surface: 'app' };
const collect = async (events: AsyncIterable<unknown>) => { const result = []; for await (const event of events) result.push(event); return result; };

describe('playback evidence for the canonical conversation', () => {
  it('counts measured positions and only consecutive completed phrases, preserving the exact original prefix', () => {
    const ledger = new AgentPlaybackLedger(); ledger.begin(metadata); ledger.text('Hola.\nQué bueno. Sigue conmigo.');
    const a = ledger.phrase('Hola.'); a.observation.progress?.(700); a.complete(true);
    const b = ledger.phrase('Qué bueno.'); b.observation.progress?.(800); b.complete(true);
    const c = ledger.phrase('Sigue conmigo.'); c.observation.progress?.(200); c.complete(false);
    expect(ledger.settle(true)).toEqual({ turnId: metadata.turnId,
      playback: { heardMs: 1700, interrupted: true, completedText: 'Hola.\nQué bueno.' } });
    expect(ledger.settle(true)).toBeNull();
  });
  it('never counts generation/queue wait as heard, and leaves an unknown duration unknown', () => {
    const ledger = new AgentPlaybackLedger(); ledger.begin(metadata); ledger.text('Aquí estoy.');
    ledger.phrase('Aquí estoy.');
    expect(ledger.settle(true)?.playback).toEqual({ heardMs: 0, interrupted: true });
    ledger.begin(metadata); ledger.text('Aquí estoy.'); ledger.phrase('Aquí estoy.').complete(true);
    expect(ledger.settle(false)?.playback).toEqual({ heardMs: null, interrupted: false, completedText: 'Aquí estoy.' });
  });
  it('keeps unsent evidence until acknowledgement and distinguishes an empty reply from muted speech', () => {
    const ledger = new AgentPlaybackLedger(); ledger.begin(metadata);
    const empty = ledger.settle(false)!;
    expect(empty.playback).toEqual({ heardMs: 0, interrupted: false });
    expect(ledger.pendingForNextTurn()).toBe(empty);
    ledger.begin({ ...metadata, turnId: metadata.conversationId }); ledger.text('Visible.');
    const phrase = ledger.phrase('Visible.'); phrase.observation.notPlayed?.(); phrase.complete(false);
    const muted = ledger.settle(false)!;
    expect(muted.playback).toEqual({ heardMs: 0, interrupted: false, notPlayed: true });
    ledger.acknowledge(empty);
    expect(ledger.pendingForNextTurn()).toBe(muted);
    ledger.acknowledge(muted);
    expect(ledger.pendingForNextTurn()).toBeUndefined();
  });
  it('confirms the literal generated text when forced phrase boundaries split a long word', () => {
    const ledger = new AgentPlaybackLedger(); const text = 'a'.repeat(500);
    ledger.begin(metadata); ledger.text(text);
    for (const part of [text.slice(0,220),text.slice(220,440),text.slice(440)]) {
      const phrase = ledger.phrase(part); phrase.observation.unmeasured?.(); phrase.complete(true);
    }
    expect(ledger.settle(false)?.playback).toEqual({ heardMs: null, interrupted: false, completedText: text });
  });
  it('never confirms buffered text after the last completed phrase on interruption', () => {
    const ledger = new AgentPlaybackLedger(); ledger.begin(metadata); ledger.text('Hola. Te cuento que mañana');
    const phrase = ledger.phrase('Hola.'); phrase.observation.progress?.(500); phrase.complete(true);
    expect(ledger.settle(true)?.playback).toEqual({ heardMs: 500, interrupted: true, completedText: 'Hola.' });
  });
  it('fences delayed callbacks and preserves one delivery receipt for internal reentry', () => {
    const ledger = new AgentPlaybackLedger(); ledger.begin(metadata); const old = ledger.phrase('Anterior.');
    ledger.begin({ ...metadata, turnId: metadata.conversationId, deliveryReceiptId: metadata.turnId }); ledger.text('Listo.');
    const fresh = ledger.phrase('Listo.'); fresh.observation.progress?.(600); fresh.complete(true);
    old.observation.progress?.(90000); old.complete(true);
    expect(ledger.settle(false)).toEqual({ turnId: metadata.conversationId, deliveryReceiptId: metadata.turnId,
      playback: { heardMs: 600, interrupted: false, completedText: 'Listo.' } });
  });
  it('keeps device fallback duration unknown even when another phrase had a measured position', () => {
    const ledger = new AgentPlaybackLedger(); ledger.begin(metadata); ledger.text('Primero. Después.');
    const a = ledger.phrase('Primero.'); a.observation.progress?.(700); a.complete(true);
    const b = ledger.phrase('Después.'); b.observation.unmeasured?.(); b.complete(true);
    expect(ledger.settle(false)?.playback).toEqual({ heardMs: null, interrupted: false, completedText: 'Primero. Después.' });
  });
});

describe('new agent transport compatibility without duplicate paid attempts', () => {
  it('keeps private screen replies out of playback evidence and its pending retry', () => {
    const ledger = new AgentPlaybackLedger();
    ledger.begin({ ...metadata, ephemeralScreen: true });
    ledger.text('Etiqueta privada de la pantalla.');
    const phrase = ledger.phrase('Etiqueta privada de la pantalla.');
    phrase.observation.unmeasured?.(); phrase.complete(true);
    expect(ledger.settle(false)?.playback).toEqual({ heardMs: null, interrupted: false });
    expect(JSON.stringify(ledger.pendingForNextTurn())).not.toContain('Etiqueta privada');
  });
  it('parses pinned metadata and never sends client history as canonical context', async () => {
    const fetcher = vi.fn<SpeechFetch>(async () => new Response(`data: ${JSON.stringify(metadata)}\n\ndata: {"type":"text","delta":"Hola."}\n\ndata: {"type":"done"}\n\n`));
    const events = await collect(streamAgentTurn(input, { text: 'Hola', history: [{ role: 'assistant', text: 'No es autoridad' }] },
      { baseUrl: 'https://api.test', fetcher, cookie: 'synthetic-cookie', web: false }, new AbortController().signal));
    expect(events[0]).toEqual(metadata);
    expect(JSON.parse(String(fetcher.mock.calls[0]![1].body))).toEqual(input);
    expect(fetcher.mock.calls[0]![0]).toBe('https://api.test/api/agent/turns');
  });
  it('falls back only when the agent route does not exist, and never after a server error or partial response', async () => {
    const fetcher = vi.fn<SpeechFetch>().mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response('data: {"type":"done"}\n\n'));
    await collect(streamAgentTurn(input, { text: 'Hola', history: [] }, { baseUrl: 'https://api.test', fetcher, web: false }, new AbortController().signal));
    expect(fetcher.mock.calls.map(call => call[0])).toEqual(['https://api.test/api/agent/turns', 'https://api.test/api/asistente/stream']);
    fetcher.mockClear().mockResolvedValue(new Response(null, { status: 503 }));
    await expect(collect(streamAgentTurn(input, { text: 'Hola', history: [] }, { baseUrl: 'https://api.test', fetcher, web: false }, new AbortController().signal)))
      .rejects.toMatchObject({ status: 503 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(collect(readAgentEvents(new Response(`data: ${JSON.stringify(metadata)}\n\ndata: {"type":"text","delta":"Hola"}\n\n`), new AbortController().signal)))
      .rejects.toThrow('interrumpió');
  });
});
