import type pg from 'pg';
import type { AgentRuntimeSnapshot } from '@mundoazul/shared';
import type { AgentIdentity, AgentTurn } from '../conversation/ports.js';
import type { StepModel, StepRequest } from '../engine/model.js';
import type { readAgentContext } from './context.js';
import { checkpointPressure, type CheckpointPressureDecision } from '../memory/token-pressure.js';
import { validateRecallQuery } from '../memory/curator-validation.js';
import { inAgentTransaction } from './transaction.js';
import { lockedRoot } from './conversation-root.js';
import { insertAgentJob } from './jobs.js';

type Context = Awaited<ReturnType<typeof readAgentContext>>;
export class AgentMemoryStore {
  constructor(private readonly pool: pg.Pool) {}
  async scheduleCurator(identity: AgentIdentity, turn: AgentTurn, runtime: AgentRuntimeSnapshot): Promise<void> {
    await inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      if (root.contextEpoch !== turn.contextEpoch) return;
      await client.query(`INSERT INTO agent_runtime.curator_state(user_id,conversation_id,context_epoch)
        VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, [identity.userId, root.id, root.contextEpoch]);
      const existing = await client.query(`UPDATE agent_runtime.jobs SET run_after=clock_timestamp()+interval '600 seconds',
        expires_at=clock_timestamp()+interval '2 days',runtime_revision=$3,runtime_digest=$4
        WHERE user_id=$1 AND context_epoch=$2 AND kind='memory.curate' AND status='accepted' RETURNING id`,
      [identity.userId, root.contextEpoch, runtime.revision, runtime.digest]);
      if (!existing.rowCount) await insertAgentJob(client, { identity, conversationId: root.id, epoch: root.contextEpoch,
        turnId: turn.id, key: `curator:${root.contextEpoch}:${turn.sourceCursor}`, kind: 'memory.curate', label: 'Ordenar recuerdos literales',
        payload: {}, runtime, delaySeconds: 600, ttlSeconds: 172800 });
    });
  }
  async pressure(identity: AgentIdentity, turn: AgentTurn, context: Context, request: StepRequest, model: StepModel, runtime: AgentRuntimeSnapshot): Promise<CheckpointPressureDecision> {
    const decision = checkpointPressure({ accountId: identity.userId, contextEpoch: turn.contextEpoch,
      baseRevision: context.checkpoint.revision, fromCursor: context.checkpoint.throughCursor, groups: context.groups, request, policy: model });
    if (decision.status !== 'pressure') return decision;
    await inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      if (root.contextEpoch !== turn.contextEpoch) return;
      await client.query(`INSERT INTO agent_runtime.checkpoints(user_id,conversation_id,context_epoch) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,
        [identity.userId, root.id, root.contextEpoch]);
      // Queued work cancelled before any provider attempt can be rearmed by fresh user activity.
      // A paid/unknown attempt remains blocked until an explicit audited Ops retry.
      await client.query(`UPDATE agent_runtime.checkpoints c SET pressure_target=NULL,blocked_reason=NULL
        WHERE c.user_id=$1 AND c.context_epoch=$2 AND c.pressure_target IS NOT NULL
          AND EXISTS(SELECT 1 FROM agent_runtime.jobs j WHERE j.id=(SELECT id FROM agent_runtime.jobs
            WHERE user_id=c.user_id AND context_epoch=c.context_epoch AND kind='checkpoint.compact' ORDER BY created_at DESC LIMIT 1)
            AND (j.status IN ('cancelled','expired') OR j.status='failed' AND j.failure_code IN ('incomplete_source','oversize_source'))
            AND NOT EXISTS(SELECT 1 FROM agent_runtime.provider_attempts a WHERE a.job_id=j.id))`, [identity.userId, root.contextEpoch]);
      const changed = await client.query(`UPDATE agent_runtime.checkpoints SET pressure_target=$5,pressure_evidence=$6,blocked_reason=NULL
        WHERE user_id=$1 AND context_epoch=$2 AND revision=$3 AND through_cursor=$4 AND pressure_target IS NULL RETURNING user_id`,
      [identity.userId, root.contextEpoch, context.checkpoint.revision, context.checkpoint.throughCursor,
        decision.evidence.throughCursor, JSON.stringify({ ...decision.evidence, measuredAt: new Date().toISOString() })]);
      if (!changed.rowCount) return;
      await insertAgentJob(client, { identity, conversationId: root.id, epoch: root.contextEpoch, turnId: turn.id,
        key: `checkpoint:${root.contextEpoch}:${context.checkpoint.throughCursor}:${decision.evidence.throughCursor}:${turn.id}`,
        kind: 'checkpoint.compact', label: 'Resumir contexto por presión', payload: { target: decision.evidence.throughCursor }, runtime, ttlSeconds: 86400 });
    });
    return decision;
  }
  recall(identity: AgentIdentity, epoch: number, rawQuery: string) {
    const query = validateRecallQuery(rawQuery);
    return inAgentTransaction(this.pool, identity, async client => (await client.query<{ quote: string; occurred_at: Date; saved_at: Date }>(
      `SELECT quote,occurred_at,saved_at FROM agent_runtime.memories WHERE user_id=$1 AND context_epoch=$2
      AND to_tsvector('spanish',quote) @@ plainto_tsquery('spanish',$3) ORDER BY saved_at DESC,id LIMIT 5`, [identity.userId, epoch, query])).rows);
  }
}
