import type { AgentRole, AgentRuntimeSnapshot } from '@mundoazul/shared';
import type { AgentIdentity, AgentTurn } from '../conversation/ports.js';
import { StepFailure, type StepResult, type StepTrace } from '../engine/model.js';
import type { AgentAttemptStore } from '../postgres/attempts.js';

/** Independent admission for every real step. No SDK retries, paid shadows or guessed zero usage. */
export async function paidAgentStep(store: AgentAttemptStore, input: { identity: AgentIdentity; turn: AgentTurn | null;
  runtime: AgentRuntimeSnapshot; role: AgentRole; signal: AbortSignal; trace?: StepTrace; jobId?: string;sourceKey?:string; onAdmit?: (id: string) => void },
execute: () => Promise<StepResult>): Promise<StepResult> {
  input.signal.throwIfAborted();
  const id = input.sourceKey?await store.admit(input.identity,input.turn,input.runtime,input.role,input.jobId,input.sourceKey):
    await store.admit(input.identity, input.turn, input.runtime, input.role, input.jobId);
  input.onAdmit?.(id);
  const started = performance.now();
  input.trace?.record('billing.admitted', { attempt_id: id, operation: input.role, runtime_digest: input.runtime.digest });
  try {
    const result = await execute();
    await store.settle(input.identity, id, { status: 'completed', usage: result.usage,
      durationMs: performance.now() - started, firstOutputMs: result.firstOutputMs });
    input.trace?.record('llm.response', { attempt_id: id, usage: result.usage, first_output_ms: result.firstOutputMs ?? null,
      duration_ms: performance.now() - started });
    return result;
  } catch (error) {
    const usage = error instanceof StepFailure ? error.usage : {};
    await store.settle(input.identity, id, { status: input.signal.aborted ? 'unknown' : 'failed', usage,
      durationMs: performance.now() - started, firstOutputMs: error instanceof StepFailure ? error.firstOutputMs : undefined,
      code: error instanceof StepFailure ? error.code : 'provider_unavailable' });
    throw error;
  }
}
