import { describe, expect, it, vi } from 'vitest';
import type { AgentEvent } from '@mundoazul/shared';
import { AgentPlaybackLedger } from '../src/lib/voice/agent-playback';
import { consumeAssistantOutput } from '../src/lib/voice/assistant-output';
import { readAgentEvents } from '../src/lib/voice/assistant-stream';
import { sendPlaybackNotice } from '../src/lib/voice/agent-receipts';
import type { SpeechFetch } from '../src/lib/voice/speech-source';

const metadata: Extract<AgentEvent, { type: 'turn' }> = { type: 'turn', created: true, status: 'active',
  turnId: '12345678-1234-4234-8234-123456789abc', conversationId: '12345678-1234-4234-8234-123456789abd', generation: 1, runtimeDigest: null };
async function* events(text: string): AsyncGenerator<AgentEvent> {
  yield metadata; yield { type: 'text', delta: text }; yield { type: 'done' };
}

describe('bounded canonical output without legacy truncation', () => {
  it('rejects a second admission without rearming audio after a deliberate stop', async () => {
    let version = 0;
    async function* repeated(): AsyncGenerator<AgentEvent> {
      yield metadata; version++; yield metadata;
      yield { type: 'text', delta: 'No debe sonar.' }; yield { type: 'done' };
    }
    const speak = vi.fn(async () => true), admitted = vi.fn();
    await expect(consumeAssistantOutput(repeated(), { signal: new AbortController().signal, playback: new AgentPlaybackLedger(),
      guidance: false, owns: () => true, audioVersion: () => version, speak, admitted,
      reply: vi.fn(), action: vi.fn(), generationDone: vi.fn() })).rejects.toThrow('DUPLICATE_TURN');
    expect(admitted).toHaveBeenCalledOnce(); expect(speak).not.toHaveBeenCalled();
  });
  it('takes audio ownership at admission, so a stop before admission does not silence the new answer', async () => {
    let version = 0;
    async function* admitted(): AsyncGenerator<AgentEvent> {
      version++; yield metadata; yield { type: 'text', delta: 'Nueva respuesta.' }; yield { type: 'done' };
    }
    const speak = vi.fn(async () => true);
    await consumeAssistantOutput(admitted(), { signal: new AbortController().signal, playback: new AgentPlaybackLedger(),
      guidance: false, owns: () => true, audioVersion: () => version, speak,
      reply: vi.fn(), action: vi.fn(), generationDone: vi.fn() });
    expect(speak).toHaveBeenCalledOnce();
  });
  it('honors a deliberate stop after admission before any phrase has played', async () => {
    let version = 0;
    async function* interrupted(): AsyncGenerator<AgentEvent> {
      yield metadata; version++; yield { type: 'text', delta: 'Respuesta antigua.' }; yield { type: 'done' };
    }
    const speak = vi.fn(async () => true);
    await consumeAssistantOutput(interrupted(), { signal: new AbortController().signal, playback: new AgentPlaybackLedger(),
      guidance: false, owns: () => true, audioVersion: () => version, speak,
      reply: vi.fn(), action: vi.fn(), generationDone: vi.fn() });
    expect(speak).not.toHaveBeenCalled();
  });

  it('continues after a playback failure without claiming the missing phrase was heard', async () => {
    const ledger = new AgentPlaybackLedger(), spoken: string[] = [];
    await consumeAssistantOutput(events('Uno. Dos. Tres. Cuatro. Cinco.'), {
      signal: new AbortController().signal, playback: ledger, guidance: false, owns: () => true, audioVersion: () => 0,
      speak: async (text, observation) => {
        spoken.push(text); observation.progress?.(500); return text !== 'Dos.';
      }, reply: vi.fn(), action: vi.fn(), generationDone: vi.fn(),
    });
    expect(spoken).toEqual(['Uno.', 'Dos.', 'Tres.', 'Cuatro.', 'Cinco.']);
    expect(ledger.settle(false)?.playback).toEqual({ heardMs: 2500, interrupted: true, completedText: 'Uno.' });
  });

  it('settles every phrase as not played when voice is disabled', async () => {
    const ledger = new AgentPlaybackLedger(), speak = vi.fn(async (_text, observation) => {
      observation.notPlayed(); return false;
    });
    await consumeAssistantOutput(events('Uno. Dos. Tres. Cuatro. Cinco.'), {
      signal: new AbortController().signal, playback: ledger, guidance: false, owns: () => true, audioVersion: () => 0,
      speak, reply: vi.fn(), action: vi.fn(), generationDone: vi.fn(),
    });
    expect(speak).toHaveBeenCalledTimes(5);
    expect(ledger.settle(false)?.playback).toEqual({ heardMs: 0, interrupted: false, notPlayed: true });
  });

  it('plays more than twelve phrases in order with at most three outstanding speaker calls', async () => {
    const phrases = Array.from({ length: 30 }, (_, i) => `Esta es la frase número ${i + 1}.`);
    let active = 0, maximum = 0;
    const spoken: string[] = [], ledger = new AgentPlaybackLedger();
    const result = await consumeAssistantOutput(events(phrases.join(' ')), {
      signal: new AbortController().signal, playback: ledger, guidance: false, owns: () => true, audioVersion: () => 0,
      speak: async (text, observation) => {
        maximum = Math.max(maximum, ++active); spoken.push(text); await Promise.resolve();
        observation.progress?.(500); active--; return true;
      }, reply: vi.fn(), action: vi.fn(), generationDone: vi.fn(),
    });
    expect(spoken).toEqual(phrases); expect(maximum).toBe(3);
    expect(result.reply).toBe(phrases.join(' '));
    expect(ledger.settle(false)?.playback).toEqual({ heardMs: 15000, interrupted: false, completedText: phrases.join(' ') });
  });

  it('bounds a single long sentence before it reaches the speaker queue', async () => {
    const text = 'a'.repeat(7999) + '.', spoken: string[] = [];
    await consumeAssistantOutput(events(text), { signal: new AbortController().signal, playback: new AgentPlaybackLedger(),
      guidance: false, owns: () => true, audioVersion: () => 0, speak: async phrase => { spoken.push(phrase); return true; },
      reply: vi.fn(), action: vi.fn(), generationDone: vi.fn() });
    expect(spoken.every(phrase => phrase.length <= 220)).toBe(true);
    expect(spoken.join('')).toBe(text);
  });

  it('accepts thousands of small SSE frames in one transport chunk without confusing total and frame limits', async () => {
    const wire = `data: ${JSON.stringify(metadata)}\n\n` + 'data: {"type":"text","delta":"a"}\n\n'.repeat(2000) + 'data: {"type":"done"}\n\n';
    const received: AgentEvent[] = [];
    for await (const event of readAgentEvents(new Response(wire), new AbortController().signal)) received.push(event);
    expect(received.filter(event => event.type === 'text')).toHaveLength(2000);
    expect(received.at(-1)).toEqual({ type: 'done' });
  });

  it('sends one interrupt receipt endpoint and retries only the identical observation on lost acknowledgement', async () => {
    const fetcher = vi.fn<SpeechFetch>().mockRejectedValueOnce(new Error('lost response')).mockResolvedValueOnce(new Response('{}'));
    const notice = { turnId: metadata.turnId, deliveryReceiptId: metadata.conversationId,
      playback: { heardMs: null, interrupted: true, completedText: 'Hola.' } };
    expect(await sendPlaybackNotice(notice, { baseUrl: 'https://api.test', fetcher, web: false, cookie: 'synthetic-cookie' })).toBe('accepted');
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.map(call => call[0])).toEqual(Array(2).fill(`https://api.test/api/agent/turns/${metadata.turnId}/interrupt`));
    expect(fetcher.mock.calls.map(call => call[1].body)).toEqual(Array(2).fill(JSON.stringify({ playback: notice.playback })));
  });
  it('does not keep or retry a definitively rejected observation', async () => {
    const fetcher = vi.fn<SpeechFetch>().mockResolvedValue(new Response('{}', { status: 409 }));
    expect(await sendPlaybackNotice({ turnId: metadata.turnId, playback: { heardMs: 0, interrupted: true } },
      { baseUrl: 'https://api.test', fetcher, web: false })).toBe('discarded');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

});
