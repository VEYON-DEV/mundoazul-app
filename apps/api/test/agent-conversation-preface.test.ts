import { createAnthropic } from '@ai-sdk/anthropic';
import { agentEventSchema } from '@mundoazul/shared';
import { describe, expect, it, vi } from 'vitest';
import { runAgentTurn, type AgentExecution, type ExecutableTool } from '../src/agent-runtime/engine/agent.js';
import { TurnGuides } from '../src/agent-runtime/engine/guides.js';
import type { StepRequest } from '../src/agent-runtime/engine/model.js';
import { boundedStepFetch, companionStep } from '../src/agent-runtime/providers/companion-step.js';

const declaration = { name: 'anotar_nota', description: 'Guarda la nota solicitada.', bytes: 200,
  parameters: { type: 'object', properties: { body: { type: 'string' } }, required: ['body'], additionalProperties: false } };
const request: StepRequest = { instructions: 'Anota lo que pidió y confirma solo después del resultado.',
  messages: [{ role: 'user', content: 'Anota que el domingo viene mi nieta.' }], tools: [declaration], exchanges: [], maxOutputTokens: 512 };
function wire(text: string | string[], name?: string) {
  const prefix = [
    { type: 'message_start', message: { id: 'msg_fixture', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 20, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...(Array.isArray(text) ? text : [text]).map(text => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })),
    { type: 'content_block_stop', index: 0 },
  ];
  const suffix = [
    ...(name ? [
      { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'call_fixture', name, input: {} } },
      { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ body: 'El domingo viene mi nieta.' }) } },
      { type: 'content_block_stop', index: 1 },
    ] : []),
    { type: 'message_delta', delta: { stop_reason: name ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 50 } },
    { type: 'message_stop' },
  ];
  const encode = (events: unknown[]) => new TextEncoder().encode(events.map(e => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join(''));
  let controller: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start(c) { controller = c; c.enqueue(encode(prefix)); } });
  return { response: new Response(stream, { headers: { 'content-type': 'text/event-stream' } }),
    finish: () => { controller.enqueue(encode(suffix)); controller.close(); } };
}
const response = (text: string | string[], name?: string) => { const w = wire(text, name); w.finish(); return w.response; };
const step = (fetch: typeof globalThis.fetch) => companionStep(createAnthropic({ apiKey: 'synthetic', fetch: boundedStepFetch(fetch) })
  .languageModel('claude-haiku-5-5'), 'anthropic', 'none');
const delay = () => new Promise(resolve => setTimeout(resolve, 40));

describe('tool prefaces from the real conversation provider', () => {
  it('keeps preface + native call → committed result → model confirmation in the canonical loop', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValueOnce(response('La voy a anotar.', 'anotar_nota'))
      .mockResolvedValueOnce(response('Anotado: el domingo viene tu nieta.'));
    const order: string[] = [], spoken: string[] = [];
    const tool: ExecutableTool = { declaration, completes: true, deadlineMs: 1000,
      parse: input => input as Record<string, unknown>, execute: async () => { order.push('execute'); return 'Nota guardada.'; } };
    const execution: AgentExecution = { model: { provider: 'anthropic', model: 'claude-haiku-5-5', maxOutputTokens: 512, step: step(transport) },
      instructions: request.instructions, messages: request.messages, history: [], tools: [tool], guides: new TurnGuides([], []),
      internalEvent: false, signal: new AbortController().signal, trace: { record: () => {} },
      fence: async () => {}, pressure: async () => {}, invoke: async (_n, _r, run) => { order.push('model'); return run(); },
      admit: async () => 'activity-fixture', complete: async () => { order.push('committed'); }, fail: async () => {},
      available: async () => true, delta: async text => { order.push('speech'); spoken.push(text); } };
    await runAgentTurn(execution);
    expect(order).toEqual(['model', 'execute', 'committed', 'model', 'speech']);
    expect(spoken).toEqual(['Anotado: el domingo viene tu nieta.']);
    const second = JSON.parse(String(transport.mock.calls[1]![1]?.body));
    expect(second.messages[1].content).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'text', text: 'La voy a anotar.' }),
      expect.objectContaining({ type: 'tool_use', name: 'anotar_nota', id: 'call_fixture' }),
    ]));
    expect(JSON.stringify(second.messages[2])).toContain('Nota guardada.');
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it('holds a tool-capable text answer until it knows there is no tool call', async () => {
    const w = wire('Hola, Diego.'), spoken: string[] = [];
    const pending = step(vi.fn<typeof fetch>().mockResolvedValue(w.response))(request, new AbortController().signal,
      async text => { spoken.push(text); });
    try { await delay(); expect(spoken).toEqual([]); } finally { w.finish(); }
    expect((await pending).toolCalls).toEqual([]);
    expect(spoken).toEqual(['Hola, Diego.']);
  });

  it('continues streaming before EOF when the step offers no tools', async () => {
    const w = wire('Hola, Diego.'), spoken: string[] = [];
    const pending = step(vi.fn<typeof fetch>().mockResolvedValue(w.response))({ ...request, tools: [] }, new AbortController().signal,
      async text => { spoken.push(text); });
    try { await vi.waitFor(() => expect(spoken).toEqual(['Hola, Diego.'])); } finally { w.finish(); }
    await pending;
  });

  it('never speaks an oversized preface and retains the UTF-8 byte bound', async () => {
    const delta = vi.fn(async (_text: string) => {});
    const transport = vi.fn<typeof fetch>().mockResolvedValue(response(Array(9).fill('á'.repeat(512)), 'anotar_nota'));
    await expect(step(transport)(request, new AbortController().signal, delta)).rejects.toMatchObject({ code: 'overflow' });
    expect(delta).not.toHaveBeenCalled(); expect(transport).toHaveBeenCalledTimes(1);
  });

  it('never speaks a preface whose tool is undeclared', async () => {
    const delta = vi.fn(async (_text: string) => {});
    await expect(step(vi.fn<typeof fetch>().mockResolvedValue(response('Ya quedó.', 'not_declared')))
      (request, new AbortController().signal, delta)).rejects.toMatchObject({ code: 'invalid_response' });
    expect(delta).not.toHaveBeenCalled();
  });

  it('does not release buffered speech after an interruption', async () => {
    const w = wire('Todavía no se ha confirmado.'), abort = new AbortController(), delta = vi.fn(async (_text: string) => {});
    const pending = step(vi.fn<typeof fetch>().mockResolvedValue(w.response))(request, abort.signal, delta);
    await delay(); abort.abort(); w.finish();
    await expect(pending).rejects.toMatchObject({ code: 'cancelled' });
    expect(delta).not.toHaveBeenCalled();
  });

  it('releases a long held answer in mobile-valid frames without splitting Unicode characters', async () => {
    const text = 'Mi nieta dice hola 🙂. '.repeat(110), spoken: string[] = [];
    expect(text.length).toBeGreaterThan(2000);
    await step(vi.fn<typeof fetch>().mockResolvedValue(response(text)))(request, new AbortController().signal,
      async delta => { spoken.push(delta); });
    expect(spoken.length).toBeGreaterThan(1);
    expect(spoken.every(delta => agentEventSchema.safeParse({ type: 'text', delta }).success)).toBe(true);
    expect(spoken.every(delta => !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(delta))).toBe(true);
    expect(spoken.join('')).toBe(text);
  });

  it('rejects an oversized native continuation before a tool can be admitted', async () => {
    const delta = vi.fn(async (_text: string) => {});
    // Escaping the quotes makes native JSON exceed 16KiB while visible text still fits 8KiB.
    await expect(step(vi.fn<typeof fetch>().mockResolvedValue(response('"'.repeat(8192), 'anotar_nota')))
      (request, new AbortController().signal, delta)).rejects.toMatchObject({ code: 'overflow' });
    expect(delta).not.toHaveBeenCalled();
  });
});
