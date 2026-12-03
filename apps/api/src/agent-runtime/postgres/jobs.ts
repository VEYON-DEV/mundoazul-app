import { createHash } from 'node:crypto';
import type pg from 'pg';
import type { AgentRuntimeSnapshot } from '@mundoazul/shared';
import type { AgentIdentity, AgentTurn } from '../conversation/ports.js';
import { AgentStoreFailure } from '../conversation/ports.js';
import type { AgentJobClaim, AgentJobKind, JobHandlerResult } from '../jobs/ports.js';
import { inAgentTransaction } from './transaction.js';
import { inWorkerTransaction } from './worker-transaction.js';
import { lockedRoot } from './conversation-root.js';

export async function insertAgentJob(client: pg.PoolClient, input: { identity: AgentIdentity; conversationId: string; epoch: number;
  turnId: string | null; key: string; kind: AgentJobKind; label: string; payload: unknown; runtime: AgentRuntimeSnapshot;
  delaySeconds?: number; ttlSeconds?: number }) {
  const row = (await client.query<{ id: string; alias: string; status: string }>(`INSERT INTO agent_runtime.jobs
    (user_id,conversation_id,context_epoch,origin_turn_id,origin_session_id,idempotency_key,alias,label,kind,payload,
      runtime_revision,runtime_digest,run_after,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7||'-'||nextval('agent_runtime.job_alias_seq'),$8,$9,$10,$11,$12,
      clock_timestamp()+$13*interval '1 second',clock_timestamp()+$14*interval '1 second')
    ON CONFLICT DO NOTHING RETURNING id,alias,status`, [input.identity.userId, input.conversationId, input.epoch,
    input.turnId, input.identity.sessionId, input.key, input.kind === 'assistant.prepare' ? 'explicacion' : input.kind === 'memory.curate' ? 'recuerdos' : 'resumen',
    input.label, input.kind, JSON.stringify(input.payload), input.runtime.revision, input.runtime.digest,
    input.delaySeconds ?? 0, input.ttlSeconds ?? 600])).rows[0];
  return row ?? (await client.query<{ id: string; alias: string; status: string }>(`SELECT id,alias,status FROM agent_runtime.jobs
    WHERE user_id=$1 AND (idempotency_key=$2 OR (kind=$3 AND kind IN ('checkpoint.compact','memory.curate') AND status='accepted')) ORDER BY created_at DESC LIMIT 1`,
  [input.identity.userId, input.key, input.kind])).rows[0];
}

export class AgentJobStore {
  constructor(private readonly pool: pg.Pool) {}
  enqueue(identity: AgentIdentity, turn: AgentTurn, runtime: AgentRuntimeSnapshot, callId: string, label: string, topic: string) {
    if (!label.trim() || label.length > 120 || !topic.trim() || topic.length > 1200) throw new AgentStoreFailure('invalid_input');
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      const active = await client.query(`SELECT 1 FROM agent_runtime.turns t JOIN agent_runtime.audio_leases l ON l.turn_id=t.id AND l.user_id=t.user_id
        WHERE t.user_id=$1 AND t.id=$2 AND t.session_id=$3 AND t.status='active' AND t.context_epoch=$4
        AND l.expires_at>clock_timestamp()`, [identity.userId, turn.id, identity.sessionId, root.contextEpoch]);
      if (!active.rowCount) throw new AgentStoreFailure('lease_lost');
      const key = 'tool:' + createHash('sha256').update(`${turn.id}:${callId}`).digest('hex');
      const previous = (await client.query('SELECT id,alias,status FROM agent_runtime.jobs WHERE user_id=$1 AND idempotency_key=$2', [identity.userId, key])).rows[0];
      if (previous) return previous as { id: string; alias: string; status: string };
      const count = (await client.query(`SELECT count(*)::int AS count FROM agent_runtime.jobs WHERE user_id=$1
        AND kind='assistant.prepare' AND created_at>clock_timestamp()-interval '24 hours'`, [identity.userId])).rows[0].count as number;
      if (count >= 24) throw new AgentStoreFailure('daily_limit');
      const job = await insertAgentJob(client, { identity, conversationId: turn.conversationId, epoch: turn.contextEpoch,
        turnId: turn.id, key, kind: 'assistant.prepare', label, payload: { topic }, runtime });
      if (!job) throw new AgentStoreFailure('conflict');
      return job;
    });
  }
  claim(owner: string): Promise<AgentJobClaim | null> {
    return inWorkerTransaction(this.pool, async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended('mundoazul-agent-worker-capacity',0))");
      if ((await client.query<{ count: number }>(`SELECT count(*)::int AS count FROM agent_runtime.jobs
        WHERE status='running' AND lease_until>clock_timestamp()`)).rows[0]!.count >= 2) return null;
      const row = (await client.query(`WITH candidate AS (
        SELECT j.id FROM agent_runtime.jobs j JOIN agent_runtime.conversation_roots r ON r.user_id=j.user_id
        WHERE j.status='accepted' AND j.run_after<=clock_timestamp() AND j.expires_at>clock_timestamp()
          AND j.context_epoch=r.context_epoch AND j.attempt_count<j.max_attempts
          AND (j.kind<>'memory.curate' OR r.last_activity_at<=clock_timestamp()-interval '600 seconds')
          AND agent_runtime.worker_session_valid(j.user_id,j.origin_session_id)
        ORDER BY j.run_after,j.created_at FOR UPDATE OF j SKIP LOCKED LIMIT 1)
        UPDATE agent_runtime.jobs j SET status='running',lease_owner=$1,lease_until=clock_timestamp()+interval '65 seconds',
          attempt_count=attempt_count+1,started_at=coalesce(started_at,clock_timestamp()) FROM candidate c WHERE j.id=c.id RETURNING j.*`, [owner])).rows[0];
      if (!row) return null;
      const runtime = (await client.query('SELECT * FROM agent_runtime.runtime_versions WHERE revision=$1 AND digest=$2', [row.runtime_revision, row.runtime_digest])).rows[0];
      if (!runtime) throw new AgentStoreFailure('conflict');
      return { id: row.id as string, userId: row.user_id as string, conversationId: row.conversation_id as string,
        contextEpoch: Number(row.context_epoch), originTurnId: row.origin_turn_id as string | null,
        identity: { userId: row.user_id as string, sessionId: row.origin_session_id as string }, alias: row.alias as string,
        label: row.label as string, kind: row.kind as AgentJobKind, payload: row.payload as Record<string, unknown>,
        runtime: { configuration: runtime.configuration, digest: runtime.digest as string, revision: Number(runtime.revision),
          updated_at: (runtime.created_at as Date).toISOString() }, owner, attempt: row.attempt_count as number, maxAttempts: row.max_attempts as number };
    });
  }
  check(claim: AgentJobClaim): Promise<boolean> {
    return inWorkerTransaction(this.pool, async client => Boolean((await client.query(`SELECT 1 FROM agent_runtime.jobs j
      JOIN agent_runtime.conversation_roots r ON r.user_id=j.user_id WHERE j.id=$1 AND j.user_id=$2 AND j.status='running'
      AND j.lease_owner=$3 AND j.lease_until>clock_timestamp() AND j.context_epoch=r.context_epoch
      AND j.expires_at>clock_timestamp() AND agent_runtime.worker_session_valid(j.user_id,j.origin_session_id)`,
    [claim.id, claim.userId, claim.owner])).rowCount));
  }
  complete(claim: AgentJobClaim, output: JobHandlerResult): Promise<boolean> {
    return inWorkerTransaction(this.pool, async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||$1,0))",[claim.userId]);
      const current = await client.query(`SELECT j.id FROM agent_runtime.jobs j JOIN agent_runtime.conversation_roots r ON r.user_id=j.user_id
        WHERE j.id=$1 AND j.user_id=$2 AND j.status='running' AND j.lease_owner=$3 AND j.lease_until>clock_timestamp()
        AND j.expires_at>clock_timestamp() AND j.context_epoch=r.context_epoch
        AND agent_runtime.worker_session_valid(j.user_id,j.origin_session_id) FOR UPDATE OF j,r`, [claim.id, claim.userId, claim.owner]);
      if (!current.rowCount) return false;
      if (output.commit) await output.commit(client);
      await client.query(`UPDATE agent_runtime.jobs SET status='completed',result=$3,finished_at=clock_timestamp(),
        lease_owner=NULL,lease_until=NULL WHERE user_id=$1 AND id=$2`, [claim.userId, claim.id, output.result]);
      if (claim.kind === 'assistant.prepare') {
        const context = (await client.query<{ id: string }>(`INSERT INTO agent_runtime.context_events
          (user_id,conversation_id,context_epoch,source_key,provenance,content) VALUES($1,$2,$3,$4,'server_event',$5)
          ON CONFLICT(user_id,context_epoch,source_key) DO UPDATE SET source_key=excluded.source_key RETURNING id`,
        [claim.userId, claim.conversationId, claim.contextEpoch, `job:${claim.id}`, `Terminó ${claim.label}. ${output.result}`])).rows[0]!;
        const event = (await client.query<{ id: string }>(`INSERT INTO agent_runtime.job_events(user_id,job_id,kind,fact,context_event_id)
          VALUES($1,$2,'completed',$3,$4) RETURNING id`, [claim.userId, claim.id, output.result, context.id])).rows[0]!;
        for (const channel of ['app_card', 'avatar_speech']) await client.query(`INSERT INTO agent_runtime.job_deliveries(user_id,event_id,channel)
          VALUES($1,$2,$3)`, [claim.userId, event.id, channel]);
        await client.query("SELECT pg_notify('mundoazul_agent_events',$1)", [claim.userId]);
      }
      return true;
    });
  }
  fail(claim: AgentJobClaim, code: string, retryable: boolean): Promise<void> {
    return inWorkerTransaction(this.pool, async client => {
      const pending = await client.query(`SELECT 1 FROM agent_runtime.jobs WHERE user_id=$1 AND kind=$2 AND status='accepted' AND id<>$3 LIMIT 1`, [claim.userId, claim.kind, claim.id]);
      const retry = retryable && claim.attempt < claim.maxAttempts && !(claim.kind !== 'assistant.prepare' && pending.rowCount);
      const changed = await client.query(`UPDATE agent_runtime.jobs SET status=$4,failure_code=$5,lease_owner=NULL,lease_until=NULL,
        finished_at=CASE WHEN $4='accepted' THEN NULL ELSE clock_timestamp() END,
        run_after=clock_timestamp()+interval '5 seconds' WHERE user_id=$1 AND id=$2 AND lease_owner=$3 AND status='running'`,
      [claim.userId, claim.id, claim.owner, retry ? 'accepted' : 'failed', code]);
      if (!changed.rowCount) return;
      if (!retry && claim.kind === 'checkpoint.compact') await client.query(`UPDATE agent_runtime.checkpoints SET blocked_reason=$3
        WHERE user_id=$1 AND context_epoch=$2`, [claim.userId, claim.contextEpoch, code]);
    });
  }
  sweep(): Promise<void> {
    return inWorkerTransaction(this.pool, async client => {
      await client.query(`UPDATE agent_runtime.jobs j SET status=CASE WHEN j.expires_at<=clock_timestamp() THEN 'expired' ELSE 'cancelled' END,
        failure_code='scope_or_ttl_expired',lease_owner=NULL,lease_until=NULL,finished_at=clock_timestamp()
        WHERE status IN ('accepted','running') AND (expires_at<=clock_timestamp()
          OR NOT EXISTS(SELECT 1 FROM agent_runtime.conversation_roots r WHERE r.user_id=j.user_id AND r.context_epoch=j.context_epoch)
          OR NOT agent_runtime.worker_session_valid(j.user_id,j.origin_session_id))`);
      // A lost execution lease is an unknown attempt, never an automatic provider replay.
      await client.query(`UPDATE agent_runtime.jobs SET status='unknown',failure_code='worker_lease_expired',
        lease_owner=NULL,lease_until=NULL,finished_at=clock_timestamp() WHERE status='running' AND lease_until<=clock_timestamp()`);
      await client.query(`UPDATE agent_runtime.turns t SET status='cancelled',finished_at=clock_timestamp()
        WHERE t.status='active' AND NOT EXISTS(SELECT 1 FROM agent_runtime.audio_leases l WHERE l.user_id=t.user_id
          AND l.turn_id=t.id AND l.expires_at>clock_timestamp())`);
      await client.query(`WITH orphaned AS (UPDATE agent_runtime.tool_calls c SET status='unknown',finished_at=clock_timestamp()
        FROM agent_runtime.turns t WHERE c.user_id=t.user_id AND c.turn_id=t.id AND c.status='admitted' AND t.status<>'active'
        RETURNING c.id,c.user_id) INSERT INTO agent_runtime.tool_results(activity_id,user_id,result)
        SELECT id,user_id,to_jsonb('La ejecución se interrumpió y su resultado quedó sin confirmar. No repitas la operación automáticamente; consulta su estado.'::text)
        FROM orphaned ON CONFLICT DO NOTHING`);
      await client.query(`UPDATE agent_runtime.provider_attempts a SET status='unknown',failure_code='execution_lease_expired',
        finished_at=clock_timestamp() WHERE a.status='admitted' AND a.created_at<clock_timestamp()-interval '2 minutes'
        AND NOT EXISTS(SELECT 1 FROM agent_runtime.turns t JOIN agent_runtime.audio_leases l ON l.turn_id=t.id
          WHERE t.id=a.turn_id AND t.status='active' AND l.expires_at>clock_timestamp())
        AND NOT EXISTS(SELECT 1 FROM agent_runtime.jobs j WHERE j.id=a.job_id AND j.status='running' AND j.lease_until>clock_timestamp())`);
      await client.query(`UPDATE agent_runtime.job_deliveries SET status='expired',completed_at=clock_timestamp()
        WHERE (status IN ('reserved','started') AND reservation_until<=clock_timestamp())
          OR (channel='avatar_speech' AND status='pending' AND created_at<clock_timestamp()-interval '30 minutes')`);
      await client.query(`UPDATE agent_runtime.checkpoints c SET blocked_reason=coalesce(c.blocked_reason,'checkpoint_job_not_running')
        WHERE c.pressure_target IS NOT NULL AND NOT EXISTS(SELECT 1 FROM agent_runtime.jobs j WHERE j.user_id=c.user_id
          AND j.context_epoch=c.context_epoch AND j.kind='checkpoint.compact' AND j.status IN ('accepted','running'))`);
    });
  }
  maintenance(): Promise<void> {
    return inWorkerTransaction(this.pool, async client => {
      await client.query(`UPDATE agent_runtime.trace_payloads SET payload='{"expired":true}'::jsonb
        WHERE expires_at<=clock_timestamp() AND payload IS DISTINCT FROM '{"expired":true}'::jsonb`);
      await client.query("DELETE FROM agent_runtime.trace_events WHERE created_at<clock_timestamp()-interval '7 days'");
    });
  }
  nextDue(): Promise<number | null> {
    return inWorkerTransaction(this.pool, async client => {
      const next = (await client.query(`SELECT min(due) AS due FROM (
        SELECT CASE WHEN j.kind='memory.curate' THEN greatest(j.run_after,r.last_activity_at+interval '600 seconds') ELSE j.run_after END AS due
          FROM agent_runtime.jobs j JOIN agent_runtime.conversation_roots r ON r.user_id=j.user_id WHERE j.status='accepted'
        UNION ALL SELECT lease_until FROM agent_runtime.jobs WHERE status='running') q`)).rows[0]?.due as Date | null;
      return next ? next.getTime() : null;
    });
  }
  list(identity: AgentIdentity, epoch: number) {
    return inAgentTransaction(this.pool, identity, async client => (await client.query(`SELECT alias,label,status,result FROM agent_runtime.jobs
      WHERE user_id=$1 AND context_epoch=$2 AND kind='assistant.prepare' ORDER BY created_at DESC LIMIT 8`, [identity.userId, epoch])).rows);
  }
  cancel(identity: AgentIdentity, epoch: number, alias: string): Promise<string | null> {
    return inAgentTransaction(this.pool, identity, async client => (await client.query<{ id: string }>(`UPDATE agent_runtime.jobs SET status='cancelled',
      failure_code='user_cancelled',lease_owner=NULL,lease_until=NULL,finished_at=clock_timestamp()
      WHERE user_id=$1 AND context_epoch=$2 AND alias=$3 AND kind='assistant.prepare' AND status IN ('accepted','running') RETURNING id`,
    [identity.userId, epoch, alias])).rows[0]?.id ?? null);
  }
}
