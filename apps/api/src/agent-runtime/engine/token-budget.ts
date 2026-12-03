export const DEFAULT_CONVERSATION_CONTEXT_TOKENS = 147_456;
export const MAX_CONVERSATION_CONTEXT_TOKENS = 262_144;
import type { StepRequest } from './model.js';
import { ToolImageResult } from './model-images.js';

export interface ContextTokenPolicy {
  /** Specialist-only admission; the model factory keeps conversational turns at two. */
  readonly maxImages?:number;
  readonly maxImageBytes?:number;
  readonly contextWindowTokens?: number;
  readonly maxContextTokens?: number;
}

/** Local admission estimate, like Closify: UTF-8/3 plus protocol overhead. Never used as billed usage. */
export const estimateTextTokens = (text: string): number => Math.max(1, Math.ceil(Buffer.byteLength(text, 'utf8') / 3));
export const TOKEN_ESTIMATOR = 'utf8_3_protocol_v1';
const IMAGE_RESERVE_TOKENS = 4096;

export function contextTokenBudget(policy: ContextTokenPolicy, outputTokens: number) {
  const requested = policy.maxContextTokens ?? DEFAULT_CONVERSATION_CONTEXT_TOKENS;
  // Production supplies the catalog window. Direct/legacy adapters without metadata stay conservatively bounded.
  const window = policy.contextWindowTokens ?? 32_768;
  const contextTokens = Math.min(requested, window, MAX_CONVERSATION_CONTEXT_TOKENS);
  return { contextTokens, responseReserveTokens: outputTokens, inputTokens: Math.max(0, contextTokens - outputTokens),
    valid: [requested, window, outputTokens].every(n => Number.isSafeInteger(n) && n > 0)
      && requested <= MAX_CONVERSATION_CONTEXT_TOKENS && outputTokens < contextTokens };
}

/** Full declarations, results, private continuation receipts and photos all consume the same token budget. */
export function stepTokenEstimate(request: StepRequest) {
  const instructions = estimateTextTokens(JSON.stringify(request.instructions))
    + (request.context ? estimateTextTokens(JSON.stringify(request.context)) + 12 : 0);
  const messages = request.messages.reduce((sum, message) => sum + estimateTextTokens(JSON.stringify(message)) + 12
    + (message.image ? IMAGE_RESERVE_TOKENS : 0), 0);
  const tools = request.tools.reduce((sum, tool) => sum + Math.ceil(tool.bytes / 3) + 24, 0);
  const exchanges = estimateTextTokens(JSON.stringify(request.exchanges)) + request.exchanges.length * 40
    + request.exchanges.reduce((sum, { result }) => sum + (result instanceof ToolImageResult ? IMAGE_RESERVE_TOKENS : 0), 0);
  const history = request.history?.reduce((sum, group) => sum + estimateTextTokens(JSON.stringify(group.exchanges)) + group.exchanges.length * 40, 0) ?? 0;
  const continuation = Math.ceil(request.exchanges.reduce((sum, exchange) => sum + (exchange.continuation?.inputBytes ?? 0), 0) / 3);
  const overhead = 256;
  return { instructions, messages, tools, exchanges, history, continuation, overhead,
    total: instructions + messages + tools + exchanges + history + continuation + overhead };
}

export function tokenBudgetTrace(request: StepRequest, policy: ContextTokenPolicy) {
  const estimate = stepTokenEstimate(request);
  const budget = contextTokenBudget(policy, request.maxOutputTokens);
  return { estimator: TOKEN_ESTIMATOR, estimated_input_tokens: estimate.total,
    context_limit_tokens: budget.contextTokens, input_limit_tokens: budget.inputTokens,
    response_reserve_tokens: budget.responseReserveTokens, estimated_instructions_tokens: estimate.instructions,
    estimated_messages_tokens: estimate.messages, estimated_tools_tokens: estimate.tools,
    estimated_exchanges_tokens: estimate.exchanges, estimated_continuation_tokens: estimate.continuation,
    estimated_history_tokens: estimate.history,
    estimated_protocol_tokens: estimate.overhead };
}
