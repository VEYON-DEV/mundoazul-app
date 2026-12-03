import type pg from 'pg';
import { AgentStoreFailure, type AgentIdentity, type PlaybackReceipt } from '../conversation/ports.js';
import { validatePlayback } from '../conversation/validation.js';

export async function recordPlaybackTx(client: pg.PoolClient, identity: AgentIdentity, turnId: string,
  epoch: number, generation: number, receipt: PlaybackReceipt): Promise<void> {
  const row = (await client.query(`SELECT t.*,m.content FROM agent_runtime.turns t
    LEFT JOIN agent_runtime.messages m ON m.turn_id=t.id AND m.user_id=t.user_id AND m.role='assistant'
    WHERE t.user_id=$1 AND t.id=$2 FOR UPDATE OF t`, [identity.userId, turnId])).rows[0];
  if (!row) throw new AgentStoreFailure('not_found');
  validatePlayback(receipt, row.ephemeral_screen === true);
  if (row.session_id !== identity.sessionId || Number(row.context_epoch) !== epoch) {
    throw new AgentStoreFailure('lease_lost');
  }
  const completed = row.ephemeral_screen?'':receipt.completedText?.trim() ?? '';
  if (completed && (typeof row.content !== 'string' || !row.content.trimStart().startsWith(completed))) throw new AgentStoreFailure('invalid_input');
  const status = receipt.notPlayed ? 'not_played' : receipt.interrupted ? 'interrupted' : 'completed';
  if (row.playback_status !== 'pending') {
    if (row.playback_status !== status || row.heard_ms !== receipt.heardMs || row.interrupted !== receipt.interrupted || (row.completed_text ?? '') !== completed) {
      throw new AgentStoreFailure('conflict');
    }
    return;
  }
  if (Number(row.generation) !== generation) throw new AgentStoreFailure('lease_lost');
  await client.query(`UPDATE agent_runtime.turns SET heard_ms=$3,interrupted=$4,completed_text=$5,playback_status=$6,
    audio_duration_ms=CASE WHEN $6='completed' THEN $3 ELSE audio_duration_ms END
    WHERE user_id=$1 AND id=$2`, [identity.userId, turnId, receipt.heardMs, receipt.interrupted,
    completed || null, status]);
  await client.query(`UPDATE agent_runtime.job_deliveries SET status=$3,heard_ms=$4,
    completed_at=coalesce(completed_at,clock_timestamp()) WHERE user_id=$1 AND reentry_turn_id=$2
    AND status IN ('reserved','started')`, [identity.userId, turnId, receipt.interrupted ? 'interrupted' : 'completed', receipt.heardMs]);
  await client.query(`UPDATE agent_runtime.audio_leases SET expires_at=clock_timestamp()
    WHERE user_id=$1 AND turn_id=$2 AND session_id=$3 AND context_epoch=$4 AND generation=$5`,
  [identity.userId, turnId, identity.sessionId, epoch, generation]);
  await client.query(`SELECT pg_notify('mundoazul_agent_events',$1) WHERE EXISTS(
    SELECT 1 FROM agent_runtime.job_deliveries d JOIN agent_runtime.job_events e ON e.id=d.event_id
    JOIN agent_runtime.jobs j ON j.id=e.job_id WHERE d.user_id=$1 AND d.channel='avatar_speech'
    AND d.status='pending' AND j.context_epoch=$2)`, [identity.userId, epoch]);
}
