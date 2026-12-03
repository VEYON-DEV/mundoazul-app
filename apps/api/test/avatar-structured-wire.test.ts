import { createAnthropic } from '@ai-sdk/anthropic';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { avatarPhotoPatchSchema } from '../src/avatar-ai/photo-patch.js';
import { boundedStepFetch, companionStep } from '../src/agent-runtime/providers/companion-step.js';
import { runStructuredRole } from '../src/agent-runtime/providers/structured-work.js';
import type { StepRequest } from '../src/agent-runtime/engine/model.js';

const proposal = { observations: { personVisible: false, hairLength: 'no-se-distingue', facialHair: 'no-se-distingue', glassesVisible: false },
  seesCane: false, selection: [], colors: [], levels: [], reason: 'Propuesta sintética.' };
function response(preface: boolean, name = 'proponer_personaje', includeTool = true) {
  const offset = preface ? 1 : 0;
  const events = [
    { type: 'message_start', message: { id: 'msg_fixture', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } },
    ...(preface ? [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Revisaré las piezas antes de preparar la propuesta.' } },
      { type: 'content_block_stop', index: 0 }] : []),
    ...(includeTool ? [{ type: 'content_block_start', index: offset, content_block: { type: 'tool_use', id: 'tool_fixture', name, input: {} } },
    { type: 'content_block_delta', index: offset, delta: { type: 'input_json_delta', partial_json: JSON.stringify(proposal) } },
    { type: 'content_block_stop', index: offset }] : []),
    { type: 'message_delta', delta: { stop_reason: includeTool ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 100 } },
    { type: 'message_stop' },
  ];
  return new Response(events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
}
const parameters = z.toJSONSchema(avatarPhotoPatchSchema);
const request: StepRequest = { instructions: 'Solo propuesta.', messages: [{ role: 'user', content: 'Estas son las piezas.' }],
  tools: [{ name: 'proponer_personaje', description: 'Piezas.', parameters, bytes: JSON.stringify(parameters).length, maxInputBytes: 4096 }],
  exchanges: [], maxOutputTokens: 512 };
const step = (transport: typeof fetch) => companionStep(createAnthropic({ apiKey: 'synthetic', fetch: boundedStepFetch(transport) })
  .languageModel('claude-haiku-5-5'), 'anthropic', 'none');

describe('structured avatar output after the real provider sent a preface plus a valid tool call', () => {
  it('requests the specialist tool directly in one paid attempt, without a conversational preface', async () => {
    const bodies: { tool_choice?: { type?: string; name?: string } }[] = [];
    const transport = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body)); bodies.push(body);
      return response(body.tool_choice?.type !== 'tool');
    });
    const snapshot = { configuration: { avatar: { max_output_tokens: 512 } } };
    const attempts = { admit: vi.fn(async () => 'attempt_fixture'), settle: vi.fn(async (_identity: unknown, _id: string, _outcome: unknown) => {}) };
    const dependencies = { runtime: { readForTurn: async () => snapshot }, attempts,
      models: { create: () => ({ provider: 'anthropic', model: 'claude-haiku-5-5', step: step(transport) }) } };
    const result = await runStructuredRole(dependencies as unknown as Parameters<typeof runStructuredRole>[0],
      { userId: 'synthetic', sessionId: 'synthetic-session' }, 'avatar', request.instructions, request.messages,
      avatarPhotoPatchSchema, new AbortController().signal);
    expect(result).toEqual(proposal);
    expect(bodies[0]?.tool_choice).toMatchObject({ type: 'tool', name: 'proponer_personaje' });
    expect(transport).toHaveBeenCalledTimes(1); expect(attempts.admit).toHaveBeenCalledTimes(1);
    expect(attempts.settle.mock.calls[0]?.[2]).toMatchObject({ status: 'completed' });
  });

  it('keeps automatic choice and carries a native preface with the tool without speaking it', async () => {
    let body: { tool_choice?: { type?: string } } | undefined;
    const transport = vi.fn<typeof fetch>(async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return response(true);
    });
    const delta = vi.fn(async (_text: string) => {});
    const result = await step(transport)(request, new AbortController().signal, delta);
    expect(result.toolCalls).toHaveLength(1);
    expect(result.continuation?.provider).toBe('anthropic');
    expect(delta).not.toHaveBeenCalled();
    expect(body?.tool_choice).toMatchObject({ type: 'auto' });
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('rejects a required tool that was not declared before making a provider request', async () => {
    const transport = vi.fn<typeof fetch>(async () => response(false));
    await expect(step(transport)({ ...request, requiredTool: 'not_declared' } as StepRequest,
      new AbortController().signal, async () => {})).rejects.toMatchObject({ code: 'invalid_response' });
    expect(transport).not.toHaveBeenCalled();
  });

  it('does not admit another declared tool when a provider ignores the required choice', async () => {
    const transport = vi.fn<typeof fetch>(async () => response(false, 'other_tool'));
    await expect(step(transport)({ ...request, requiredTool: 'proponer_personaje',
      tools: [...request.tools, { ...request.tools[0]!, name: 'other_tool' }] },
    new AbortController().signal, async () => {})).rejects.toMatchObject({ code: 'invalid_response' });
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('classifies a missing required call as an invalid response rather than a provider outage', async () => {
    const transport = vi.fn<typeof fetch>(async () => response(true, 'proponer_personaje', false));
    await expect(step(transport)({ ...request, requiredTool: 'proponer_personaje' },
      new AbortController().signal, async () => {})).rejects.toMatchObject({ code: 'invalid_response' });
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
