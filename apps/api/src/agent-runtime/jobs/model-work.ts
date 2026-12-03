import type { AgentJobClaim } from './ports.js';
import type { AgentModelFactory } from '../providers/model-factory.js';
import type { AgentAttemptStore } from '../postgres/attempts.js';
import { paidAgentStep } from '../providers/paid-step.js';
import { StepFailure } from '../engine/model.js';
import type { AgentJobStore } from '../postgres/jobs.js';
import { AgentJobFailure } from './failure.js';

export async function runJobModel<T>(deps: { models: Pick<AgentModelFactory, 'create'>; attempts: AgentAttemptStore; jobs: AgentJobStore }, claim: AgentJobClaim,
  role: 'conversation' | 'curator' | 'checkpoint', instructions: string, content: string, signal: AbortSignal, decode: (text: string) => T): Promise<T> {
  const model = deps.models.create(claim.runtime, role);
  let text = '';
  let decoded: { value: T } | undefined;
  let invalidOutput = false;
  try { await paidAgentStep(deps.attempts, { identity: claim.identity, turn: null, runtime: claim.runtime, role, signal, jobId: claim.id },
    async () => {
      if (!await deps.jobs.check(claim)) throw new AgentJobFailure('stale_scope', false);
      const result = await model.step({ instructions, messages: [{ role: 'user', content }], tools: [], exchanges: [],
      maxOutputTokens: model.maxOutputTokens ?? 2048 }, signal, async delta => {
      signal.throwIfAborted(); text += delta;
      if (Buffer.byteLength(text) > 8192) throw new StepFailure('overflow');
      });
      try { decoded = { value: decode(text) }; }
      catch { invalidOutput = true; throw new StepFailure('invalid_response', result.usage); }
      return result;
    }); } catch (error) {
    if (invalidOutput) throw new AgentJobFailure('invalid_output', false);
    throw error;
  }
  signal.throwIfAborted();
  if (!decoded) throw new StepFailure('invalid_response');
  return decoded.value;
}
