import type pg from 'pg';
import type { AgentIdentity, AgentTurn, PlaybackReceipt } from '../conversation/ports.js';
import { AgentStoreFailure } from '../conversation/ports.js';
import { requireAgentId } from '../conversation/validation.js';
import { inAgentTransaction } from './transaction.js';
import { lockedRoot } from './conversation-root.js';
import { recordPlaybackTx } from './playback.js';

export class AgentTurnLifecycle {
  constructor(private readonly pool: pg.Pool) {}
  pin(identity: AgentIdentity, turn: AgentTurn, digest: string): Promise<void> {
    return inAgentTransaction(this.pool, identity, async client => {
      const saved = await client.query(`UPDATE agent_runtime.turns SET runtime_digest=$3 WHERE user_id=$1 AND id=$2
        AND session_id=$4 AND status='active' AND runtime_digest IS NULL RETURNING id`, [identity.userId, turn.id, digest, identity.sessionId]);
      if (!saved.rowCount) throw new AgentStoreFailure('conflict');
    });
  }
  metadata(identity: AgentIdentity, turnId: string) {
    requireAgentId(turnId);
    return inAgentTransaction(this.pool, identity, async client => {
      const row = (await client.query<{ runtime_digest: string | null; status: AgentTurn['status'] }>(
        'SELECT runtime_digest,status FROM agent_runtime.turns WHERE user_id=$1 AND id=$2 AND session_id=$3',
        [identity.userId, turnId, identity.sessionId])).rows[0];
      if (!row) throw new AgentStoreFailure('not_found');
      return row;
    });
  }
  observe(identity: AgentIdentity, turn: AgentTurn, metrics: Record<string, number>, generated = false): Promise<void> {
    const allowed = ['stt_ms', 'llm_first_token_ms', 'llm_complete_ms', 'tts_first_audio_ms', 'total_ms'];
    if (Object.entries(metrics).some(([key, value]) => !allowed.includes(key) || !Number.isFinite(value) || value < 0 || value > 600000)) {
      throw new AgentStoreFailure('invalid_input');
    }
    return inAgentTransaction(this.pool, identity, async client => {
      await client.query(`UPDATE agent_runtime.turns SET metrics=metrics||$4::jsonb,
        generated_at=CASE WHEN $5 THEN coalesce(generated_at,clock_timestamp()) ELSE generated_at END
        WHERE user_id=$1 AND id=$2 AND session_id=$3 AND context_epoch=$6`,
      [identity.userId, turn.id, identity.sessionId, JSON.stringify(metrics), generated, turn.contextEpoch]);
    });
  }
  started(identity: AgentIdentity, turnId: string): Promise<void> {
    requireAgentId(turnId);
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      const updated = await client.query(`UPDATE agent_runtime.audio_leases l SET expires_at=clock_timestamp()+interval '90 seconds'
        FROM agent_runtime.turns t WHERE l.user_id=$1 AND l.turn_id=$2 AND l.session_id=$3 AND l.context_epoch=$4
        AND l.generation=$5 AND t.id=l.turn_id AND t.user_id=l.user_id AND t.playback_status='pending'
        AND t.status IN ('active','completed') AND l.expires_at>clock_timestamp() AND agent_runtime.person_session_valid()
        RETURNING l.turn_id`, [identity.userId, turnId, identity.sessionId, root.contextEpoch, root.generation]);
      if (!updated.rowCount) throw new AgentStoreFailure('lease_lost');
      await client.query(`UPDATE agent_runtime.job_deliveries SET status='started',started_at=coalesce(started_at,clock_timestamp()),
        reservation_until=clock_timestamp()+interval '2 minutes' WHERE user_id=$1 AND reentry_turn_id=$2 AND status IN ('reserved','started')`,
      [identity.userId, turnId]);
    });
  }
  audioOutput(identity: AgentIdentity, turnId: string, observation: { at: Date; firstAudioMs: number }): Promise<void> {
    requireAgentId(turnId);
    return inAgentTransaction(this.pool, identity, async client => {
      // Record the observed turn, even if playback was later interrupted; never retarget the current turn.
      await client.query(`UPDATE agent_runtime.turns t SET audio_sent_at=least(t.audio_sent_at,$4::timestamptz),
        metrics=CASE WHEN t.audio_sent_at IS NULL OR t.audio_sent_at>$4::timestamptz
          THEN t.metrics||jsonb_build_object('tts_first_audio_ms',$5::integer) ELSE t.metrics END
        FROM agent_runtime.conversation_roots r WHERE t.user_id=$1 AND t.id=$2 AND t.session_id=$3
        AND r.user_id=t.user_id AND r.context_epoch=t.context_epoch`,
      [identity.userId, turnId, identity.sessionId, observation.at, Math.min(600000, Math.round(observation.firstAudioMs))]);
    });
  }
  legacyOffered(identity: AgentIdentity, turn: AgentTurn): Promise<void> {
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      if (root.contextEpoch !== turn.contextEpoch || root.generation !== turn.generation) return;
      // Older APKs can play audio, but never report it. Preserve the offered proposal
      // in context without falsely claiming muted, played or read output.
      await client.query(`UPDATE agent_runtime.turns SET playback_status='legacy_unconfirmed',interrupted=false
        WHERE user_id=$1 AND id=$2 AND session_id=$3 AND status='completed' AND playback_status='pending'`,
      [identity.userId, turn.id, identity.sessionId]);
    });
  }
  interrupt(identity: AgentIdentity, turnId: string, receipt?: PlaybackReceipt): Promise<void> {
    requireAgentId(turnId);
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      const row = (await client.query(`SELECT * FROM agent_runtime.turns WHERE user_id=$1 AND id=$2
        AND session_id=$3 FOR UPDATE`, [identity.userId, turnId, identity.sessionId])).rows[0];
      if (!row) throw new AgentStoreFailure('not_found');
      if (Number(row.context_epoch) !== root.contextEpoch || Number(row.generation) !== root.generation) throw new AgentStoreFailure('lease_lost');
      if (receipt) await recordPlaybackTx(client, identity, turnId, root.contextEpoch, root.generation, receipt);
      await client.query(`UPDATE agent_runtime.turns SET status='superseded',finished_at=coalesce(finished_at,clock_timestamp())
        WHERE user_id=$1 AND id=$2 AND (status='active' OR status='completed' AND playback_status IN ('pending','interrupted'))`, [identity.userId, turnId]);
      await client.query(`UPDATE agent_runtime.job_deliveries SET status=$3,heard_ms=$4,completed_at=coalesce(completed_at,clock_timestamp())
        WHERE user_id=$1 AND reentry_turn_id=$2 AND status IN ('reserved','started')`,
      [identity.userId, turnId, receipt && !receipt.interrupted ? 'completed' : 'interrupted', receipt?.heardMs ?? null]);
    });
  }
}
