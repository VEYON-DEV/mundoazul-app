import { describe, expect, it } from 'vitest';
import { runAgentTurn, type AgentExecution, type ExecutableTool } from '../src/agent-runtime/engine/agent.js';
import { TurnGuides } from '../src/agent-runtime/engine/guides.js';
import type { StepExchange, StepModel, StepRequest, StepResult } from '../src/agent-runtime/engine/model.js';

function setup(model: StepModel, tools: ExecutableTool[] = []) {
  const order: string[] = [], saved: StepExchange[] = [], requests: StepRequest[] = [], text: string[] = [];
  const abort = new AbortController();
  const execution: AgentExecution = {
    model, instructions: 'Responde con naturalidad.', messages: [{ role: 'user', content: 'Ayúdame' }], history: [], tools,
    guides: new TurnGuides([], []), internalEvent: false, signal: abort.signal, trace: { record: () => {} },
    fence: async () => { abort.signal.throwIfAborted(); }, pressure: async () => {},
    invoke: async (_step, request, run) => { order.push('model'); requests.push(request); return run(); },
    admit: async (_step, ordinal) => { order.push('admit'); return `activity-${ordinal}`; },
    complete: async (_id, exchange) => { order.push('complete'); saved.push(exchange); },
    fail: async (_id, unknown) => { order.push(unknown ? 'unknown' : 'failed'); }, available: async () => true,
    delta: async value => { text.push(value); },
  };
  return { execution, order, saved, requests, text, abort };
}
const fake = (step: StepModel['step']): StepModel => ({ provider: 'offline', model: 'fixture', maxOutputTokens: 256,
  contextWindowTokens: 147456, maxContextTokens: 147456, step });
const result = (toolCalls: StepResult['toolCalls'] = []): StepResult => ({ usage: { totalInputTokens: 100, totalOutputTokens: 10 }, toolCalls });
function tool(execute: ExecutableTool['execute'], completes = true): ExecutableTool {
  return { declaration: { name: 'preparar_trabajo', description: 'Prepara algo', parameters: { type: 'object' }, bytes: 100 },
    completes, deadlineMs: 1000, parse: value => value as Record<string, unknown>, execute };
}

describe('Peluchia agent loop parity through domain ports', () => {
  it('continues tool → exact durable result → model instead of a scripted shortcut', async () => {
    let calls = 0;
    const s = setup(fake(async (request, _signal, delta) => {
      if (calls++ === 0) return result([{ id: 'call-1', name: 'preparar_trabajo', input: { objetivo: 'caminar' } }]);
      expect(request.exchanges[0]?.result).toBe('El trabajo quedó aceptado. Todavía no terminó.');
      await delta('Lo estoy preparando.'); return result();
    }), [tool(async () => 'El trabajo quedó aceptado. Todavía no terminó.')]);
    await runAgentTurn(s.execution);
    expect(s.order).toEqual(['model', 'admit', 'complete', 'model']);
    expect(s.text.join('')).toBe('Lo estoy preparando.');
    expect(s.saved[0]?.activityId).toBe('activity-1');
  });

  it('settles a completed effect before checking the interruption and never starts another model call', async () => {
    let s: ReturnType<typeof setup>;
    s = setup(fake(async () => result([{ id: 'call-1', name: 'preparar_trabajo', input: {} }])),
      [tool(async () => { s.abort.abort(new Error('user interrupted')); return 'Quedó guardado.'; })]);
    await expect(runAgentTurn(s.execution)).rejects.toThrow('user interrupted');
    expect(s.saved.map(exchange => exchange.result)).toEqual(['Quedó guardado.']);
    expect(s.order).toEqual(['model', 'admit', 'complete']);
  });

  it('bounds three model requests/two tools and never executes an extra tool on the closing step', async () => {
    const s = setup(fake(async () => result([{ id: crypto.randomUUID(), name: 'preparar_trabajo', input: {} }])),
      [tool(async () => 'Aceptado')]);
    await expect(runAgentTurn(s.execution)).rejects.toMatchObject({ code: 'invalid_response' });
    expect(s.requests).toHaveLength(3);
    expect(s.saved).toHaveLength(2);
    expect(s.requests[2]?.tools).toEqual([]);
  });

  it('does not repeat a call id and leaves an ambiguous durable effect unknown', async () => {
    const s = setup(fake(async () => result([{ id: 'same', name: 'preparar_trabajo', input: {} }])),
      [tool(async () => 'Aceptado')]);
    await expect(runAgentTurn(s.execution)).rejects.toMatchObject({ code: 'invalid_response' });
    expect(s.saved).toHaveLength(1);
    const uncertain = setup(fake(async () => result([{ id: 'effect', name: 'preparar_trabajo', input: {} }])),
      [tool(async () => { throw new Error('ack lost'); })]);
    await expect(runAgentTurn(uncertain.execution)).rejects.toThrow('ack lost');
    expect(uncertain.order).toEqual(['model', 'admit', 'unknown']);
  });

  it('admits one independent empty-output recovery and never treats an internal silent turn as failure', async () => {
    const s = setup(fake(async () => result()));
    await expect(runAgentTurn(s.execution)).rejects.toMatchObject({ code: 'invalid_response' });
    expect(s.requests).toHaveLength(2);
    const silent = setup(fake(async () => result()));
    await runAgentTurn({ ...silent.execution, internalEvent: true });
    expect(silent.requests).toHaveLength(1);
    expect(silent.text).toEqual([]);
  });

  it('does not execute a globally disabled tool after turn admission', async () => {
    let executed = false, step = 0;
    const s = setup(fake(async (_request, _signal, delta) => {
      if (step++ === 0) return result([{ id: 'call', name: 'preparar_trabajo', input: {} }]);
      await delta('Esa opción ya no está disponible.'); return result();
    }), [tool(async () => { executed = true; return 'incorrect'; })]);
    await runAgentTurn({ ...s.execution, available: async () => false });
    expect(executed).toBe(false);
    expect(s.saved[0]?.result).toContain('ya no está disponible');
  });
});
