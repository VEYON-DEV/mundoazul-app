import { createHash } from 'node:crypto';
import type pg from 'pg';
import { AgentStoreFailure, type AgentIdentity, type AgentTurn, type PlaybackReceipt } from '../conversation/ports.js';
import { requireAgentId } from '../conversation/validation.js';
import { lockedRoot } from './conversation-root.js';
import { inAgentTransaction } from './transaction.js';
import { recordPlaybackTx } from './playback.js';

export interface PendingAgentEvent { receiptId: string; label: string }
export class AgentDeliveryStore {
  constructor(private readonly pool: pg.Pool) {}
  cards(identity: AgentIdentity) {
    return inAgentTransaction(this.pool, identity, async client => (await client.query(`SELECT d.receipt_id AS id,j.alias,j.label,e.fact,
      e.created_at FROM agent_runtime.job_deliveries d JOIN agent_runtime.job_events e ON e.id=d.event_id AND e.user_id=d.user_id
      JOIN agent_runtime.jobs j ON j.id=e.job_id JOIN agent_runtime.conversation_roots r ON r.user_id=d.user_id
      WHERE d.user_id=$1 AND d.channel='app_card' AND d.status='pending' AND j.context_epoch=r.context_epoch
      ORDER BY e.created_at LIMIT 20`, [identity.userId])).rows);
  }
  next(identity: AgentIdentity): Promise<PendingAgentEvent | null> {
    return inAgentTransaction(this.pool, identity, async client => {
      const row = (await client.query(`SELECT d.receipt_id,j.label FROM agent_runtime.job_deliveries d
        JOIN agent_runtime.job_events e ON e.id=d.event_id JOIN agent_runtime.jobs j ON j.id=e.job_id
        JOIN agent_runtime.conversation_roots r ON r.user_id=j.user_id WHERE d.user_id=$1 AND d.channel='avatar_speech'
        AND d.status='pending' AND j.context_epoch=r.context_epoch ORDER BY d.created_at LIMIT 1`, [identity.userId])).rows[0];
      return row ? { receiptId: row.receipt_id as string, label: row.label as string } : null;
    });
  }
  /** Reservation and event-turn admission share the root lock. Internal events never create a user message. */
  begin(identity: AgentIdentity, intent: PendingAgentEvent): Promise<AgentTurn> {
    requireAgentId(intent.receiptId);
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      if (!(await client.query<{ valid: boolean }>('SELECT agent_runtime.person_session_valid() AS valid')).rows[0]?.valid) throw new AgentStoreFailure('lease_lost');
      const row = (await client.query(`SELECT d.*,j.context_epoch FROM agent_runtime.job_deliveries d
        JOIN agent_runtime.job_events e ON e.id=d.event_id JOIN agent_runtime.jobs j ON j.id=e.job_id
        WHERE d.user_id=$1 AND d.receipt_id=$2 AND d.channel='avatar_speech' FOR UPDATE OF d`, [identity.userId, intent.receiptId])).rows[0];
      if (!row || row.status !== 'pending' || Number(row.context_epoch) !== root.contextEpoch) throw new AgentStoreFailure('conflict');
      const lease = (await client.query(`SELECT *,expires_at>clock_timestamp() AS valid FROM agent_runtime.audio_leases
        WHERE user_id=$1 FOR UPDATE`, [identity.userId])).rows[0];
      const active = await client.query("SELECT 1 FROM agent_runtime.turns WHERE user_id=$1 AND status='active'", [identity.userId]);
      const unconfirmed = lease && (await client.query("SELECT 1 FROM agent_runtime.turns WHERE id=$1 AND playback_status='pending'", [lease.turn_id])).rowCount;
      if (active.rowCount || lease?.valid && (lease.session_id !== identity.sessionId || unconfirmed)) throw new AgentStoreFailure('lease_busy');
      const generation = lease?.valid ? root.generation : root.generation + 1;
      const digest = createHash('sha256').update(`internal:${intent.receiptId}`).digest('hex');
      const turn = (await client.query(`INSERT INTO agent_runtime.turns(user_id,conversation_id,session_id,client_turn_id,
        request_digest,context_epoch,generation,surface) VALUES($1,$2,$3,$4,$5,$6,$7,'internal') RETURNING *`,
      [identity.userId, root.id, identity.sessionId, intent.receiptId, digest, root.contextEpoch, generation])).rows[0]!;
      await client.query(`UPDATE agent_runtime.job_deliveries SET status='reserved',session_id=$3,turn_id=$4,reentry_turn_id=$4,
        reservation_until=clock_timestamp()+interval '2 minutes' WHERE user_id=$1 AND receipt_id=$2`, [identity.userId, intent.receiptId, identity.sessionId, turn.id]);
      await client.query(`UPDATE agent_runtime.conversation_roots SET generation=$2 WHERE user_id=$1`, [identity.userId, generation]);
      await client.query(`INSERT INTO agent_runtime.audio_leases(user_id,conversation_id,session_id,generation,context_epoch,turn_id,expires_at)
        VALUES($1,$2,$3,$4,$5,$6,clock_timestamp()+interval '90 seconds') ON CONFLICT(user_id) DO UPDATE SET
        session_id=excluded.session_id,generation=excluded.generation,context_epoch=excluded.context_epoch,turn_id=excluded.turn_id,expires_at=excluded.expires_at`,
      [identity.userId, root.id, identity.sessionId, generation, root.contextEpoch, turn.id]);
      return { id: turn.id as string, conversationId: root.id, userId: identity.userId, sessionId: identity.sessionId,
        contextEpoch: root.contextEpoch, generation, sourceCursor: Number(turn.source_cursor), status: 'active', created: true,
        occurredAt: (turn.created_at as Date).toISOString(), interruptedTurnId: null };
    });
  }
  receipt(identity: AgentIdentity, receiptId: string, input: { started?: boolean; playback?: PlaybackReceipt }): Promise<void> {
    requireAgentId(receiptId);
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      const row = (await client.query(`SELECT d.*,j.context_epoch FROM agent_runtime.job_deliveries d
        JOIN agent_runtime.job_events e ON e.id=d.event_id JOIN agent_runtime.jobs j ON j.id=e.job_id
        WHERE d.user_id=$1 AND d.receipt_id=$2 FOR UPDATE OF d`, [identity.userId, receiptId])).rows[0];
      if (!row || Number(row.context_epoch) !== root.contextEpoch) throw new AgentStoreFailure('not_found');
      if (row.channel === 'app_card') {
        if (input.playback || input.started) throw new AgentStoreFailure('invalid_input');
        await client.query(`UPDATE agent_runtime.job_deliveries SET status='completed',session_id=$3,
          completed_at=coalesce(completed_at,clock_timestamp()) WHERE user_id=$1 AND receipt_id=$2`, [identity.userId, receiptId, identity.sessionId]);
        return;
      }
      if (row.session_id !== identity.sessionId || !['reserved', 'started', 'completed', 'interrupted'].includes(row.status as string)) throw new AgentStoreFailure('lease_lost');
      if (input.playback) {
        await recordPlaybackTx(client, identity, row.turn_id as string, root.contextEpoch, root.generation, input.playback);
        await client.query(`UPDATE agent_runtime.job_deliveries SET status=$3,heard_ms=$4,completed_at=coalesce(completed_at,clock_timestamp())
          WHERE user_id=$1 AND receipt_id=$2`, [identity.userId, receiptId, input.playback.interrupted ? 'interrupted' : 'completed', input.playback.heardMs]);
      } else if (input.started) {
        await client.query(`UPDATE agent_runtime.job_deliveries SET status='started',started_at=coalesce(started_at,clock_timestamp())
          WHERE user_id=$1 AND receipt_id=$2 AND status IN ('reserved','started')`, [identity.userId, receiptId]);
      } else throw new AgentStoreFailure('invalid_input');
    });
  }
}
