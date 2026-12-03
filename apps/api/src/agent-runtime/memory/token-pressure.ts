import type { StepRequest } from '../engine/model.js';
import { contextTokenBudget, stepTokenEstimate, TOKEN_ESTIMATOR, type ContextTokenPolicy } from '../engine/token-budget.js';

export const CHECKPOINT_INPUT_THRESHOLD = 128_000;
export const CHECKPOINT_RECENT_EXCHANGES = 4;
/** Canonical reader boundary: one whole turn/event and all its paired tool exchanges, never individual messages. */
export interface CheckpointExchangeBoundary {
  readonly throughCursor: number;
  readonly complete: boolean;
  readonly literalMessages: number;
  readonly origin?: 'voice' | 'app_activity' | 'server_event';
}
export interface CheckpointPressureSnapshot {
  readonly accountId: string;
  readonly contextEpoch: number;
  readonly baseRevision: number;
  readonly fromCursor: number;
  readonly request: StepRequest;
  readonly policy: ContextTokenPolicy;
  /** Entire uncovered literal suffix, in canonical order; includes incomplete groups. */
  readonly groups: readonly CheckpointExchangeBoundary[];
}
export interface CheckpointPressureEvidence {
  readonly contextEpoch: number;
  readonly baseRevision: number;
  readonly fromCursor: number;
  readonly throughCursor: number;
  readonly estimator: typeof TOKEN_ESTIMATOR;
  readonly estimatedInputTokens: number;
  readonly inputLimitTokens: number;
  readonly responseReserveTokens: number;
  readonly literalEntries: number;
  readonly literalMessages: number;
  readonly preservedEntries: number;
}
interface PressureMetrics {
  readonly estimatedInputTokens: number;
  readonly inputLimitTokens: number;
  readonly literalEntries: number;
  readonly literalMessages: number;
}
export type CheckpointPressureDecision = PressureMetrics & (
  | { readonly status: 'below_threshold' | 'budget_too_small' | 'no_compactable_prefix' }
  | { readonly status: 'pressure'; readonly evidence: CheckpointPressureEvidence; readonly preservedEntries: number }
);
/** Local scheduling estimate only. Never a provider count call, usage quantity or billing measurement. */
export function checkpointPressure(snapshot: CheckpointPressureSnapshot): CheckpointPressureDecision {
  let previous = snapshot.fromCursor;
  if (![snapshot.contextEpoch, snapshot.baseRevision, previous].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Invalid checkpoint boundary');
  }
  for (const group of snapshot.groups) {
    if (!Number.isSafeInteger(group.throughCursor) || group.throughCursor <= previous
      || !Number.isSafeInteger(group.literalMessages) || group.literalMessages < 0) throw new Error('Invalid checkpoint boundary');
    previous = group.throughCursor;
  }
  const estimate = stepTokenEstimate(snapshot.request);
  const budget = contextTokenBudget(snapshot.policy, snapshot.request.maxOutputTokens);
  const metrics = { estimatedInputTokens: estimate.total, inputLimitTokens: budget.inputTokens,
    literalEntries: snapshot.groups.length, literalMessages: snapshot.groups.reduce((sum, group) => sum + group.literalMessages, 0) };
  if (!budget.valid || budget.inputTokens < CHECKPOINT_INPUT_THRESHOLD) return { ...metrics, status: 'budget_too_small' };
  if (estimate.total < CHECKPOINT_INPUT_THRESHOLD) return { ...metrics, status: 'below_threshold' };
  const complete = snapshot.groups.filter(group => group.complete);
  const voice = complete.filter(group => (group.origin ?? 'voice') === 'voice');
  // Lifecycle/event bursts must not evict the child's recent conversation from the literal suffix.
  const recentGroup = complete.at(-CHECKPOINT_RECENT_EXCHANGES);
  const recentVoice = voice.at(-CHECKPOINT_RECENT_EXCHANGES) ?? voice[0];
  const firstPreserved = recentGroup && recentVoice
    ? recentGroup.throughCursor < recentVoice.throughCursor ? recentGroup : recentVoice : recentGroup;
  let compacted = 0;
  for (const group of snapshot.groups) {
    if (!firstPreserved || !group.complete || group.throughCursor >= firstPreserved.throughCursor) break;
    compacted++;
  }
  const last = snapshot.groups[compacted - 1];
  if (!last) return { ...metrics, status: 'no_compactable_prefix' };
  const preservedEntries = snapshot.groups.length - compacted;
  return { ...metrics, status: 'pressure', preservedEntries, evidence: {
    contextEpoch: snapshot.contextEpoch, baseRevision: snapshot.baseRevision, fromCursor: snapshot.fromCursor,
    throughCursor: last.throughCursor, estimator: TOKEN_ESTIMATOR, ...metrics,
    responseReserveTokens: budget.responseReserveTokens, preservedEntries,
  } };
}
