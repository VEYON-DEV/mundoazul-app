import type pg from 'pg';
import type { AgentOpsProbeRequest, AgentOpsProbeResponse } from '@mundoazul/shared';
import type { AgentIdentity } from '../conversation/ports.js';
import { StepFailure, type LanguageUsage } from '../engine/model.js';
import type { AgentRuntimeStore } from '../postgres/runtime-configuration.js';
import type { AgentAttemptStore } from '../postgres/attempts.js';
import { inOpsTransaction } from '../postgres/ops-transaction.js';
import type { AgentModelFactory } from '../providers/model-factory.js';
import { paidAgentStep } from '../providers/paid-step.js';

export class AgentModelProbe {
  private active = 0;
  private readonly perOperator = new Map<string, { active: number; recent: number[] }>();
  constructor(private readonly pool: pg.Pool, private readonly runtime: AgentRuntimeStore,
    private readonly models: Pick<AgentModelFactory, 'create'>, private readonly attempts: AgentAttemptStore) {}
  async run(identity: AgentIdentity, request: AgentOpsProbeRequest, external: AbortSignal): Promise<AgentOpsProbeResponse> {
    const state = this.perOperator.get(identity.userId) ?? { active: 0, recent: [] };
    state.recent = state.recent.filter(time => time > Date.now() - 60_000);
    if (this.active >= 8 || state.active >= 2 || state.recent.length >= 5) throw new Error('probe_busy');
    // Reserve synchronously: authorization/catalog reads must not open a parallel-admission race.
    this.active++; state.active++; state.recent.push(Date.now()); this.perOperator.set(identity.userId, state);
    const signal = AbortSignal.any([external, AbortSignal.timeout(60_000)]);
    const started = performance.now();
    let text = '', attemptId: string | null = null, usage: LanguageUsage = {}, first: number | undefined, code: string | null = null;
    try {
      const runtime = await this.runtime.prepareProbe(identity, request);
      const role = request.role ?? 'conversation';
      const model = this.models.create(runtime, role);
      const response = await paidAgentStep(this.attempts, { identity, turn: null, runtime, role, signal,
        onAdmit: id => { attemptId = id; } }, async () => {
        const result = await model.step({ instructions: 'Esta es una prueba de voz conversacional. Responde en español natural y brevemente. No uses herramientas ni reveles razonamiento interno.',
        messages: [{ role: 'user', content: request.text }], tools: [], exchanges: [], maxOutputTokens: runtime.configuration[role].max_output_tokens },
        signal, async delta => { text += delta; });
        if (!text.trim() || result.toolCalls.length) throw new StepFailure('invalid_response', result.usage);
        return result;
      });
      usage = response.usage; first = response.firstOutputMs;
    } catch (error) {
      if (attemptId === null) throw error;
      code = error instanceof StepFailure ? error.code : 'provider_unavailable';
      if (error instanceof StepFailure) { usage = error.usage; first = error.firstOutputMs; }
    }
    finally {
      this.active--; state.active--;
      for (const [key, entry] of this.perOperator) if (!entry.active && (entry.recent.at(-1) ?? 0) < Date.now() - 60_000) this.perOperator.delete(key);
    }
    const amount = attemptId ? await inOpsTransaction(this.pool, identity, false, async client =>
      (await client.query<{ amount: string | null }>('SELECT amount FROM agent_runtime.provider_attempts WHERE user_id=$1 AND id=$2', [identity.userId, attemptId])).rows[0]?.amount ?? null) : null;
    return { ok: code === null, attempt_id: attemptId, text, duration_ms: Math.round(performance.now() - started), first_output_ms: first ?? null,
      usage: { ...usage }, amount, currency: 'USD', error_code: code };
  }
}
