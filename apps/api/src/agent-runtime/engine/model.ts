import type { ContextTokenPolicy } from './token-budget.js';
import { contextTokenBudget, stepTokenEstimate } from './token-budget.js';
import { ToolImageResult, type LanguageImage } from './model-images.js';

export { LanguageImage, ToolImageResult } from './model-images.js';

export class ToolTextResult {
  constructor(readonly text: string) {}
  toJSON(): string { return this.text; }
}
export interface AgentMessage { readonly role: 'user' | 'assistant'; readonly content: string; readonly image?: LanguageImage }
export interface StepToolCall { readonly id: string; readonly name: string; readonly input: Readonly<Record<string, unknown>> }
export interface StepExchange { readonly call: StepToolCall; readonly result: unknown; readonly activityId?: string;
  readonly continuation?: StepContinuation }
export interface StepContinuation { readonly provider: string; readonly model: string; readonly inputBytes: number }
export interface StepHistoryGroup { readonly afterMessage: number; readonly exchanges: readonly StepExchange[] }
export interface TurnTool { readonly name: string; readonly description: string; readonly parameters: Readonly<Record<string, unknown>>;
  readonly bytes: number; readonly maxInputBytes?: number }
export interface StepRequest {
  readonly instructions: string; readonly messages: readonly AgentMessage[]; readonly exchanges: readonly StepExchange[];
  /** Lo que cambia en cada turno (hora, lugar, citas, datos, guías). Va después del historial para que las
   * instrucciones y el historial se relean del caché; sin soporte, el adaptador lo suma a las instrucciones. */
  readonly context?: string;
  readonly history?: readonly StepHistoryGroup[]; readonly tools: readonly TurnTool[]; readonly maxOutputTokens: number;
  /** Internal specialists can require a declared tool; ordinary conversation keeps automatic choice. */
  readonly requiredTool?: string;
}
export interface LanguageUsage {
  readonly totalInputTokens?: number; readonly totalOutputTokens?: number; readonly requestId?: string;
  readonly inputTokens?: number; readonly outputTokens?: number; readonly cachedInputTokens?: number;
  /** Escrito al caché en este pedido. Informativo: sigue sumado en inputTokens, como hasta ahora. */
  readonly cacheWriteTokens?: number;
  readonly reasoningTokens?: number; readonly audioSeconds?: number; readonly characters?: number; readonly utf8Bytes?: number; readonly requests?: number;
}
export interface StepResult { readonly usage: LanguageUsage; readonly toolCalls: readonly StepToolCall[];
  readonly firstOutputMs?: number; readonly finishReason?: StepFinishReason; readonly continuation?: StepContinuation }
export type StepFinishReason = 'stop' | 'tool-calls' | 'length' | 'content-filter' | 'other';
export type LanguageProvider = 'anthropic' | 'google' | 'openai' | 'groq' | 'together';
export type LanguageReasoning = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type LanguageMessage = AgentMessage;
export interface DatedFact { readonly texto: string; readonly dicho: string; readonly guardado?: string }
export interface StepTrace { record(kind: string, data: unknown, step?: number): void }
export interface StepModel extends ContextTokenPolicy {
  readonly provider: string; readonly model: string; readonly images?: boolean; readonly maxOutputTokens?: number;
  readonly toolResultImages?: boolean;
  step(request: StepRequest, signal: AbortSignal, delta: (text: string) => Promise<void>, trace?: StepTrace): Promise<StepResult>;
}
export class StepFailure extends Error {
  constructor(readonly code: 'cancelled' | 'overflow' | 'invalid_response' | 'provider_unavailable' | 'timeout',
    readonly usage: LanguageUsage = {}, readonly firstOutputMs?: number, readonly finishReason?: StepFinishReason) { super(code); }
}
export { StepFailure as VoiceFailure };
export function parseToolCall(id: string, name: string, input: unknown): StepToolCall {
  if (!id || id.length > 200 || !/^[a-z][a-z0-9_]{0,63}$/.test(name) || !input || typeof input !== 'object'
    || Array.isArray(input) || Buffer.byteLength(JSON.stringify(input)) > 4096) throw new StepFailure('invalid_response');
  return { id, name, input: input as Readonly<Record<string, unknown>> };
}
export const STEP_TRANSPORT_BYTES = 2 * 1024 * 1024;
export const STEP_CONTINUATION_BYTES = 16_384;
export const MAX_CONTINUATION_INPUT_BYTES = 2 * STEP_CONTINUATION_BYTES;
export const STEP_OUTPUT_BYTES = 8192;
export const MAX_STEP_OUTPUT_TOKENS = 8192;
export const TURN_LIMITS = Object.freeze({ steps: 3, toolCalls: 2 });
export const utf8Bytes = (value: string): number => Buffer.byteLength(value, 'utf8');
export function continuationInputBytes(request: Pick<StepRequest, 'exchanges'>): number {
  let total = 0;
  for (const exchange of request.exchanges) {
    const bytes = exchange.continuation?.inputBytes ?? 0;
    if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > STEP_CONTINUATION_BYTES) throw new StepFailure('overflow');
    total += bytes;
    if (total > MAX_CONTINUATION_INPUT_BYTES) throw new StepFailure('overflow');
  }
  return total;
}
export function stepInputBytes(request: StepRequest): number {
  const tools = request.tools.reduce((sum, tool, index) => sum + tool.bytes + (index > 0 ? 1 : 0), 0);
  return utf8Bytes(JSON.stringify({ ...request, tools: [] })) + tools + continuationInputBytes(request);
}
/** Same transport, pair and input/output budget rules as the frozen Peluchia model port. */
export function validateStep(request: StepRequest, policy: ContextTokenPolicy = {}): void {
  if (request.requiredTool !== undefined && (!/^[a-z][a-z0-9_]{0,63}$/.test(request.requiredTool)
    || !request.tools.some(tool => tool.name === request.requiredTool))) throw new StepFailure('invalid_response');
  continuationInputBytes(request);
  const budget = contextTokenBudget(policy, request.maxOutputTokens);
  const toolImages = request.exchanges.flatMap(exchange => exchange.result instanceof ToolImageResult ? [exchange.result.image()] : []);
  const images = [...request.messages.flatMap(message => message.image ? [message.image] : []), ...toolImages];
  const imageLimit=policy.maxImages??2,imageBytes=policy.maxImageBytes??8*1024*1024;
  if (!Number.isSafeInteger(request.maxOutputTokens) || request.maxOutputTokens < 1 || request.maxOutputTokens > MAX_STEP_OUTPUT_TOKENS
    || !Number.isSafeInteger(imageLimit)||imageLimit<1||imageLimit>32||!Number.isSafeInteger(imageBytes)||imageBytes<1||imageBytes>16*1024*1024
    || images.length > imageLimit || images.some(image => image.data().byteLength > 4 * 1024 * 1024)
    || images.reduce((sum,image)=>sum+image.data().byteLength,0)>imageBytes
    || request.exchanges.length > 2 || stepInputBytes(request) > STEP_TRANSPORT_BYTES
    || (request.history ?? []).some(group => !Number.isSafeInteger(group.afterMessage) || group.afterMessage < 0
      || group.afterMessage >= request.messages.length || group.exchanges.length > 2
      || group.exchanges.some(exchange => exchange.continuation || exchange.result instanceof ToolImageResult))
    || !budget.valid || stepTokenEstimate(request).total > budget.inputTokens) throw new StepFailure('overflow');
}
