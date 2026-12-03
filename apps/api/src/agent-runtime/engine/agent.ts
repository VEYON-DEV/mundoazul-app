import { fitContext, ContextOverflow } from './context-fit.js';
import { MAX_STEP_OUTPUT_TOKENS, STEP_OUTPUT_BYTES, TURN_LIMITS, StepFailure, ToolImageResult, ToolTextResult, parseToolCall,
  type AgentMessage, type StepExchange, type StepHistoryGroup, type StepModel, type StepRequest, type StepResult,
  type StepToolCall, type StepTrace, type TurnTool } from './model.js';
import { tokenBudgetTrace } from './token-budget.js';
import type { TurnGuides } from './guides.js';

export interface ExecutableTool { readonly declaration: TurnTool; readonly completes: boolean; readonly deadlineMs: number;
  parse(input: unknown): Readonly<Record<string, unknown>>;
  execute(call: StepToolCall, signal: AbortSignal): Promise<unknown>;
  afterComplete?(call: StepToolCall): Promise<void> }
export interface AgentExecution {
  readonly model: StepModel; readonly instructions: string; readonly messages: readonly AgentMessage[];
  /** Lo de este turno; las guías residentes se suman aquí y no a las instrucciones fijas. */
  readonly context?: string;
  readonly history: readonly StepHistoryGroup[]; readonly tools: readonly ExecutableTool[]; readonly guides: TurnGuides;
  readonly internalEvent: boolean; readonly signal: AbortSignal; readonly trace: StepTrace;
  fence(): Promise<void>;
  pressure(request: StepRequest): Promise<void>;
  invoke(step: number, request: StepRequest, execute: () => Promise<StepResult>): Promise<StepResult>;
  admit(step: number, ordinal: number, call: StepToolCall): Promise<string>;
  complete(activityId: string, exchange: StepExchange): Promise<void>;
  fail(activityId: string, unknown: boolean): Promise<void>;
  available(name: string): Promise<boolean>;
  delta(text: string): Promise<void>;
}
class EmptyStep extends StepFailure {}

/** Peluchia's bounded model → tool → durable result → model loop, with adult/domain ports. */
export async function runAgentTurn(execution: AgentExecution): Promise<void> {
  const { model, signal, trace } = execution;
  const maxOutputTokens = model.maxOutputTokens ?? 256;
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > MAX_STEP_OUTPUT_TOKENS) throw new StepFailure('overflow');
  const budget = maxOutputTokens * TURN_LIMITS.steps;
  const exchanges: StepExchange[] = [];
  let tools = 0, outputBytes = 0, outputCharacters = 0, reservedOutput = 0;
  let recoveredEmpty = false, pressureChecked = false, firstOutput = true;
  for (let step = 0; step < TURN_LIMITS.steps; step++) {
    signal.throwIfAborted();
    let request: StepRequest;
    for (;;) {
      const rendered = execution.guides.render(execution.context ?? '', exchanges);
      const context = [rendered.instructions.trim(),
        recoveredEmpty ? 'El paso anterior quedó vacío. Responde brevemente al último mensaje con el contexto disponible.' : ''].filter(Boolean).join('\n');
      const candidate: StepRequest = { exchanges: rendered.exchanges, instructions: execution.instructions,
        ...(context ? { context } : {}),
        messages: execution.messages, history: execution.guides.history(execution.history),
        tools: !recoveredEmpty && tools < TURN_LIMITS.toolCalls && step < TURN_LIMITS.steps - 1
          ? execution.tools.map(tool => tool.declaration) : [], maxOutputTokens };
      if (!pressureChecked) { pressureChecked = true; await execution.pressure(candidate); }
      try { request = fitContext(candidate, model); break; }
      catch (error) {
        if (!(error instanceof ContextOverflow) || !execution.guides.evictOldest()) throw error;
      }
    }
    trace.record('context.budget', { status: 'accepted', ...tokenBudgetTrace(request, model) }, step);
    reservedOutput += maxOutputTokens;
    if (reservedOutput > budget) throw new StepFailure('overflow');
    let meaningful = false;
    let result: StepResult;
    try {
      result = await execution.invoke(step, request, async () => {
        await execution.fence();
        const generated = await model.step(request, signal, async text => {
          signal.throwIfAborted();
          if (!meaningful && !text.trim()) return;
          meaningful = true;
          outputBytes += Buffer.byteLength(text);
          outputCharacters += text.length;
          if (outputBytes > STEP_OUTPUT_BYTES || outputCharacters > 8000) throw new StepFailure('overflow');
          if (firstOutput) { await execution.fence(); firstOutput = false; }
          signal.throwIfAborted();
          await execution.delta(text);
        }, { record: (kind, data) => trace.record(kind, data, step) });
        if (generated.toolCalls.length > 1 || (meaningful && generated.toolCalls.length)
          || (!request.tools.length && generated.toolCalls.length)) throw new StepFailure('invalid_response', generated.usage);
        if (!generated.toolCalls.length && !meaningful && !execution.internalEvent) throw new EmptyStep('invalid_response', generated.usage);
        return generated;
      });
    } catch (error) {
      trace.record('llm.failed', { code: error instanceof StepFailure ? error.code : 'unavailable' }, step);
      if (!(error instanceof EmptyStep) || recoveredEmpty || step >= 2 || signal.aborted) throw error;
      reservedOutput += Math.max(0, (error.usage.totalOutputTokens ?? 0) - maxOutputTokens);
      if (reservedOutput > budget) throw new StepFailure('overflow', error.usage);
      recoveredEmpty = true; continue;
    }
    signal.throwIfAborted();
    reservedOutput += Math.max(0, (result.usage.totalOutputTokens ?? 0) - maxOutputTokens);
    if (reservedOutput > budget) throw new StepFailure('overflow', result.usage);
    if (!result.toolCalls.length) return;
    const raw = result.toolCalls[0]!;
    const registered = execution.tools.find(tool => tool.declaration.name === raw.name);
    if (!registered || exchanges.some(exchange => exchange.call.id === raw.id)) throw new StepFailure('invalid_response');
    const call = parseToolCall(raw.id, raw.name, registered.parse(raw.input));
    if (++tools > TURN_LIMITS.toolCalls) throw new StepFailure('overflow');
    await execution.fence();
    const activityId = await execution.admit(step, tools, call);
    const own = new AbortController();
    const toolSignal = registered.completes ? own.signal : AbortSignal.any([signal, own.signal]);
    const deadline = setTimeout(() => own.abort(new StepFailure('timeout')), registered.deadlineMs);
    let completed = false;
    trace.record('tool.start', { activity_id: activityId, call }, step);
    try {
      const publicResult = await execution.available(call.name) ? await registered.execute(call, toolSignal)
        : 'Esta herramienta ya no está disponible. Continúa con las que siguen habilitadas.';
      const exchange: StepExchange = { call, result: publicResult, activityId, ...(result.continuation ? { continuation: result.continuation } : {}) };
      // The journal gets text. The live exchanges keep the image until the turn ends.
      const savedResult = publicResult instanceof ToolImageResult ? publicResult.historyText
        : publicResult instanceof ToolTextResult ? publicResult.text : publicResult;
      await execution.complete(activityId, { ...exchange, result: savedResult });
      completed = true;
      if (!(publicResult instanceof ToolImageResult)) trace.record('tool.result', { activity_id: activityId, call, result: savedResult }, step);
      signal.throwIfAborted(); toolSignal.throwIfAborted(); await execution.fence();
      await registered.afterComplete?.(call);
      exchanges.push(exchange);
    } catch (error) {
      trace.record(completed ? 'tool.ack_failed' : 'tool.failed', { activity_id: activityId,
        code: error instanceof StepFailure ? error.code : 'unavailable' }, step);
      if (!completed) await execution.fail(activityId, registered.completes);
      throw error;
    } finally { clearTimeout(deadline); own.abort(); }
  }
}
