import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, randomBytes } from 'node:crypto';
import type { StepTrace } from '../engine/model.js';
import { streamText, isStepCount, ToolChoiceViolationError, type JSONValue, type LanguageModel as SdkModel, type LanguageModelUsage, type ModelMessage,
  type TextStreamPart, type ToolSet } from 'ai';
import type { LanguageUsage, LanguageProvider, LanguageReasoning } from '../engine/model.js';
import { VoiceFailure } from '../engine/model.js';
import { StepFailure, ToolImageResult, ToolTextResult, STEP_TRANSPORT_BYTES, STEP_OUTPUT_BYTES, STEP_CONTINUATION_BYTES, utf8Bytes, validateStep,
  type StepModel, type StepRequest, type StepToolCall, type StepContinuation, type StepFinishReason } from '../engine/model.js';
import { parseToolCall } from '../engine/model.js';
import { difference, requestId, tokenCount } from './provider-metadata.js';
import { languageOptions } from './language-options.js';
import { stepDeadline } from './step-deadline.js';
import { languageMessages } from './language-messages.js';
import type { ContextTokenPolicy } from '../engine/token-budget.js';
import { compileToolSet } from './tool-declarations.js';
const requestContext = new AsyncLocalStorage<{ readonly trace: StepTrace | undefined; readonly toolImage: boolean }>();
const MEDIA_TRANSPORT_ALLOWANCE_BYTES = 12 * 1024 * 1024;
/*
 * Huella del comienzo de cada pedido (modelo, herramientas, instrucciones, opciones y cada mensaje), para ver
 * qué parte cambió entre dos pasos cuando el caché no se relee. Son HMAC con una clave que vive solo en este
 * proceso: comparan pedidos entre sí, sin guardar ni permitir reconstruir texto. Las marcas de caché se quitan
 * antes (la marca móvil no rompe el caché) y se informa aparte dónde iban.
 */
const PRINT_KEY = randomBytes(32);
const unmarked = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null, (key, item: unknown) => key === 'cache_control' ? undefined : item));
const print = (value: unknown) => createHmac('sha256', PRINT_KEY).update(JSON.stringify(unmarked(value))).digest('hex').slice(0, 12);
export function prefixPrint(body: unknown): Record<string, unknown> | undefined {
  if (!body || typeof body !== 'object' || !('messages' in body) || !Array.isArray(body.messages)) return undefined;
  const request = body as { model?: unknown; tools?: unknown; system?: unknown; thinking?: unknown; output_config?: unknown; messages: unknown[] };
  const marked = (value: unknown) => JSON.stringify(value ?? null).includes('"cache_control"');
  return { model: typeof request.model === 'string' ? request.model : null, tools: print(request.tools), system: print(request.system),
    options: print({ thinking: request.thinking, output_config: request.output_config }), messages: request.messages.map(print),
    marks: [...(marked(request.system) ? ['system'] : []), ...request.messages.flatMap((message, index) => marked(message) ? [index] : [])] };
}

export function boundedStepFetch(transport: typeof fetch): typeof fetch {
  return (input, init) => {
    const context = requestContext.getStore();
    if (typeof init?.body !== 'string' || utf8Bytes(init.body) > STEP_TRANSPORT_BYTES + MEDIA_TRANSPORT_ALLOWANCE_BYTES) return Promise.reject(new StepFailure('overflow'));
    const observer = context?.trace;
    try {
      const body: unknown = JSON.parse(init.body);
      const safe: unknown = JSON.parse(JSON.stringify(body, (key, value: unknown) => {
        if (/^(thought_?signature|encrypted_content|signature|inline_?data|file_?data)$/i.test(key)) return '[omitido]';
        if (value && typeof value === 'object' && 'thought' in value && value.thought === true) return { type: 'reasoning', omitted: true };
        if (value && typeof value === 'object' && 'type' in value &&
          ['image', 'input_image', 'image_url', 'file', 'input_file'].includes(String(value.type))) return { type: 'image', omitted: true };
        return value;
      }));
      if (utf8Bytes(JSON.stringify(safe)) > STEP_TRANSPORT_BYTES) return Promise.reject(new StepFailure('overflow'));
      if (observer) {
        try { const prefix = prefixPrint(context.toolImage ? safe : body); if (prefix) observer.record('provider.prefix', prefix); } catch { /* Observer is optional. */ }
        try { observer.record('provider.request', { boundary: 'http', body: safe }); } catch { /* Observer is optional. */ }
      }
    } catch { return Promise.reject(new StepFailure('invalid_response')); }
    return transport(input, init).then(response => {
      try {
        const id = requestId(response.headers.get('request-id') ?? response.headers.get('x-request-id'));
        observer?.record('provider.response', { status: response.status, ...(id ? { request_id: id } : {}) });
      } catch { /* No response body, headers or remote error are forwarded to diagnostics. */ }
      return response;
    });
  };
}
function metering(usage: LanguageModelUsage, responseId: unknown): LanguageUsage {
  const input = tokenCount(usage.inputTokens); const output = tokenCount(usage.outputTokens);
  const cache = tokenCount(usage.inputTokenDetails.cacheReadTokens);
  const write = tokenCount(usage.inputTokenDetails.cacheWriteTokens);
  const thought = tokenCount(usage.outputTokenDetails.reasoningTokens);
  const cached = input !== undefined && cache !== undefined && cache <= input ? cache : undefined;
  const written = input !== undefined && write !== undefined && write <= input ? write : undefined;
  const reasoning = output !== undefined && thought !== undefined && thought <= output ? thought : undefined;
  const uncached = difference(input, cached); const visible = difference(output, reasoning); const id = requestId(responseId);
  return { ...(input !== undefined ? { totalInputTokens: input } : {}), ...(output !== undefined ? { totalOutputTokens: output } : {}),
    ...(cached !== undefined ? { cachedInputTokens: cached } : {}), ...(written ? { cacheWriteTokens: written } : {}),
    ...(reasoning !== undefined ? { reasoningTokens: reasoning } : {}),
    ...(uncached !== undefined ? { inputTokens: uncached } : {}), ...(visible !== undefined ? { outputTokens: visible } : {}),
    ...(id ? { requestId: id } : {}) };
}
class NativeContinuation implements StepContinuation {
  readonly #message: Extract<ModelMessage, { role: 'assistant' }>;
  readonly inputBytes: number;
  constructor(readonly provider: string, readonly model: string, message: Extract<ModelMessage, { role: 'assistant' }>) {
    this.#message = message;
    this.inputBytes = utf8Bytes(JSON.stringify(message));
    if (this.inputBytes > STEP_CONTINUATION_BYTES) throw new StepFailure('overflow');
  }
  message(provider: string, model: string): ModelMessage {
    if (provider !== this.provider || model !== this.model) throw new StepFailure('invalid_response');
    return this.#message;
  }
}
type SdkToolOutput = Extract<Extract<ModelMessage, { role: 'tool' }>['content'][number], { type: 'tool-result' }>['output'];
function toolOutput(result: StepRequest['exchanges'][number]['result']): SdkToolOutput {
  if (result instanceof ToolImageResult) {
    const image = result.image();
    return { type: 'content', value: [
      { type: 'text', text: result.text },
      { type: 'file', mediaType: image.mimeType, data: { type: 'data', data: image.data() } },
    ] };
  }
  if (result instanceof ToolTextResult) return { type: 'text', value: result.text };
  return { type: 'json', value: JSON.parse(JSON.stringify(result)) as JSONValue };
}
const EPHEMERAL = { anthropic: { cacheControl: { type: 'ephemeral' } } } as const;
/** Claude models that take a `role: "system"` message after the history (no beta header needed). */
export const midConversationSystem = (provider: LanguageProvider, model: string) => provider === 'anthropic'
  && /^claude-(?:opus-(?:5|5-5|4-8)|fable-5(?:-[12])?|mythos-5(?:-[12])?|sonnet-5-5|haiku-5-5)(?:$|[-@])/.test(model);
/**
 * With `cache`, the turn context goes as a system message right after the last history message, which carries the
 * cache breakpoint: the next turn rereads everything up to there. Returns whether the context was placed.
 */
function messages(request: StepRequest, provider: string, model: string, images: boolean, cache = false): { list: ModelMessage[]; placed: boolean } {
  const result: ModelMessage[] = [];
  const append = (exchange: StepRequest['exchanges'][number]) => {
    const native = exchange.continuation;
    if (native && !(native instanceof NativeContinuation)) throw new StepFailure('invalid_response');
    result.push(native ? native.message(provider, model) : { role: 'assistant', content: [
      { type: 'tool-call', toolCallId: exchange.call.id, toolName: exchange.call.name, input: exchange.call.input },
    ] });
    result.push({ role: 'tool', content: [{ type: 'tool-result', toolCallId: exchange.call.id, toolName: exchange.call.name,
      output: toolOutput(exchange.result) }] });
  };
  const history = new Map<number, StepRequest['exchanges'][number][]>();
  for (const group of request.history ?? []) history.set(group.afterMessage, [...history.get(group.afterMessage) ?? [], ...group.exchanges]);
  languageMessages(request.messages, images).forEach((message, index) => {
    result.push(message);
    for (const exchange of history.get(index) ?? []) append(exchange);
  });
  // A mid-conversation system message must follow a user turn (tool results count) and precede the assistant.
  const last = result.at(-1);
  const placed = cache && Boolean(request.context) && (last?.role === 'user' || last?.role === 'tool');
  if (placed) {
    if (last?.role === 'user') result[result.length - 1] = { ...last, providerOptions: { ...last.providerOptions, ...EPHEMERAL } };
    result.push({ role: 'system', content: request.context! });
  }
  for (const exchange of request.exchanges) append(exchange);
  return { list: result, placed };
}
function withRequestContext(step: StepModel['step'], policy: ContextTokenPolicy): StepModel['step'] {
  return async (request, signal, delta, trace) => {
    validateStep(request, policy);
    return requestContext.run({ trace, toolImage: request.exchanges.some(exchange => exchange.result instanceof ToolImageResult) },
      () => step(request, signal, delta, trace));
  };
}

export function supportsToolResultImages(provider: LanguageProvider, model: string, protocol: 'responses' | 'chat'): boolean {
  return provider === 'anthropic' || (provider === 'openai' && protocol === 'responses')
    || (provider === 'google' && /(?:^|\/)gemini-3(?:[.-]|$)/.test(model));
}

export function companionStep(model: Exclude<SdkModel, string>, provider: LanguageProvider, reasoning?: LanguageReasoning, protocol: 'responses' | 'chat' = 'responses', temperature?: number, images = false, policy: ContextTokenPolicy = {}): StepModel['step'] {
  return withRequestContext(async (request, signal, delta, trace) => {
    signal.throwIfAborted();
    if (requestContext.getStore()?.toolImage && (!images || !supportsToolResultImages(provider, model.modelId, protocol))) {
      throw new StepFailure('invalid_response');
    }
    if (provider === 'openai' && protocol === 'chat' && (reasoning ?? 'low') !== 'none' && request.tools.length) throw new StepFailure('invalid_response');
    const abort = new AbortController(); const forward = () => {
      abort.abort(signal.reason instanceof VoiceFailure ? signal.reason : new VoiceFailure('cancelled'));
    };
    signal.addEventListener('abort', forward, { once: true });
    const deadline = stepDeadline(provider, abort, trace);
    let usage: LanguageUsage = {}; let meaningful = false; let bytes = 0; let toolInputBytes = 0, toolInputLimit = 1024;
    let pendingText = '';
    let finishReason: StepFinishReason | undefined;
    const started = performance.now(); let firstOutputAt: number | undefined;
    const firstOutputMs = () => firstOutputAt === undefined ? undefined : Math.max(0, Math.round(firstOutputAt - started));
    const calls: StepToolCall[] = []; const startedTools = new Set<string>();
    const tools = request.tools.length ? compileToolSet(request.tools, provider) : undefined;
    let reader: ReadableStreamDefaultReader<TextStreamPart<ToolSet>> | undefined;
    let failure: VoiceFailure | undefined;
    try {
      // Tool-capable steps hold bounded text until EOF and speak it only without a call.
      // Native continuations replay a tool preface; other adapters drop it. It is never spoken.
      // Only conversation turns (they carry a turn context) mark cache breakpoints; one-off work stays as it was.
      const cache = Boolean(request.context) && midConversationSystem(provider, model.modelId);
      const compiled = messages(request, provider === 'openai' ? `${provider}.${protocol}` : provider, model.modelId, images, cache);
      const system = request.context && !compiled.placed ? `${request.instructions}\n${request.context}` : request.instructions;
      const result = streamText({ model, messages: compiled.list, allowSystemInMessages: compiled.placed,
        instructions: compiled.placed ? { role: 'system', content: system, providerOptions: EPHEMERAL } : system,
        ...(tools ? { tools, toolChoice: request.requiredTool ? { type: 'tool' as const, toolName: request.requiredTool } : 'auto' as const } : {}),
        stopWhen: isStepCount(1), maxRetries: 0, streamRetries: 0,
        maxOutputTokens: request.maxOutputTokens, abortSignal: abort.signal,
        telemetry: { isEnabled: false, recordInputs: false, recordOutputs: false }, onError: () => {},
        ...languageOptions(provider, reasoning, protocol, temperature, request.exchanges.some(exchange => exchange.continuation)),
      });
      reader = result.stream.getReader();
      for (;;) {
        const next = await reader.read(); if (next.done) break;
        const part = next.value;
        if (part.type === 'finish-step') {
          usage = metering(part.usage, part.response.id);
          finishReason = (['stop', 'tool-calls', 'length', 'content-filter'] as const).find(reason => reason === part.finishReason) ?? 'other';
        }
        if ((part.type === 'text-delta' && part.text.trim()) || part.type === 'tool-input-start') {
          firstOutputAt ??= performance.now(); deadline.progress();
        } else if (part.type === 'tool-input-delta' && startedTools.size) deadline.progress();
        if (failure) continue;
        try {
          abort.signal.throwIfAborted();
          if (part.type === 'text-delta') {
            bytes += utf8Bytes(part.text); if (bytes > STEP_OUTPUT_BYTES) throw new StepFailure('overflow', usage);
            if (part.text.trim()) meaningful = true;
            if (tools) pendingText += part.text;
            else if (meaningful) await delta(part.text);
          }
          if (part.type === 'tool-input-start') {
            startedTools.add(part.id);
            toolInputLimit = Math.min(4096, request.tools.find(tool => tool.name === part.toolName)?.maxInputBytes ?? 1024);
            if (!tools) {
              try { trace?.record('tool.blocked', { call: { id: part.id, name: part.toolName }, code: 'tool_limit', duration_ms: 0 }); }
              catch { /* An observer cannot change the bounded continuation policy. */ }
            }
            if (!tools || startedTools.size > 1 || part.providerExecuted) throw new StepFailure('invalid_response', usage);
          }
          if (part.type === 'tool-input-delta') {
            toolInputBytes += utf8Bytes(part.delta);
            if (toolInputBytes > toolInputLimit || !tools) throw new StepFailure('invalid_response', usage);
          }
          if (part.type === 'tool-call') {
            if (!tools || calls.length || part.invalid || part.providerExecuted) throw new StepFailure('invalid_response', usage);
            calls.push(parseToolCall(part.toolCallId, part.toolName, part.input));
          }
          if (part.type === 'error' || part.type === 'tool-error') {
            if (part.error instanceof StepFailure) throw part.error;
            if (ToolChoiceViolationError.isInstance(part.error)) throw new StepFailure('invalid_response', usage);
            throw new StepFailure('provider_unavailable', usage);
          }
          if (part.type === 'abort') throw new StepFailure('cancelled', usage);
        } catch (error: unknown) {
          failure = error instanceof VoiceFailure ? error : new VoiceFailure('provider_unavailable');
          abort.abort(failure);
        }
      }
      deadline.close();
      if (failure) throw failure;
      abort.signal.throwIfAborted();
      if (finishReason === 'length') throw new StepFailure('overflow', usage);
      if (finishReason === 'content-filter') throw new StepFailure('invalid_response', usage);
      if (request.requiredTool && (calls.length !== 1 || calls[0]?.name !== request.requiredTool)) throw new StepFailure('invalid_response', usage, firstOutputMs());
      if (tools && !calls.length && meaningful) {
        // The mobile wire allows 2000 UTF-16 units; 1000 code points cannot split a surrogate pair.
        for (const piece of pendingText.trimStart().match(/[\s\S]{1,1000}/gu) ?? []) {
          abort.signal.throwIfAborted(); await delta(piece);
        }
        abort.signal.throwIfAborted();
      }
      const timing = firstOutputMs();
      const assistant = (provider === 'anthropic' || provider === 'google' || (provider === 'openai' && protocol === 'responses')) && calls.length
        ? (await result.finalStep).response.messages.find(message => message.role === 'assistant') : undefined;
      return { usage, toolCalls: calls, ...(timing !== undefined ? { firstOutputMs: timing } : {}),
        ...(finishReason ? { finishReason } : {}),
        ...(assistant ? { continuation: new NativeContinuation(provider === 'openai' ? `${provider}.${protocol}` : provider, model.modelId, assistant) } : {}) };
    } catch (error: unknown) {
      const reason: unknown = abort.signal.reason;
      throw new StepFailure(reason instanceof VoiceFailure ? reason.code : error instanceof VoiceFailure ? error.code : 'provider_unavailable', usage, firstOutputMs(), finishReason);
    } finally {
      abort.abort(new VoiceFailure('cancelled')); deadline.close();
      signal.removeEventListener('abort', forward); reader?.releaseLock();
    }
  }, policy);
}
