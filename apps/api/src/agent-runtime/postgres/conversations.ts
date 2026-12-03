import type pg from 'pg';
import { randomUUID } from 'node:crypto';
import { AgentStoreFailure, type AgentIdentity, type AgentTurn, type BeginAgentTurn, type PlaybackReceipt, type TurnStatus } from '../conversation/ports.js';
import { requireAgentId, validateBegin } from '../conversation/validation.js';
import { companionStartNote } from '../conversation/companion-start.js';
import { lockedRoot } from './conversation-root.js';
import { readAgentContext } from './context.js';
import { recordPlaybackTx } from './playback.js';
import { inAgentTransaction } from './transaction.js';

interface TurnRow {
  id: string; conversation_id: string; user_id: string; session_id: string; context_epoch: string; generation: string;
  source_cursor: string; status: TurnStatus; created_at: Date; interrupted_turn_id: string | null; request_digest: string;
  ephemeral_screen?:boolean;
}
const turnDto = (row: TurnRow, created: boolean): AgentTurn => ({ id: row.id, conversationId: row.conversation_id,
  userId: row.user_id, sessionId: row.session_id, contextEpoch: Number(row.context_epoch), generation: Number(row.generation),
  sourceCursor: Number(row.source_cursor), status: row.status, created, occurredAt: row.created_at.toISOString(),
  interruptedTurnId: row.interrupted_turn_id,...(row.ephemeral_screen?{ephemeralScreen:true}:{}) });

export class AgentConversationStore {
  constructor(private readonly pool: pg.Pool) {}
  open(identity: AgentIdentity) { return inAgentTransaction(this.pool, identity, client => lockedRoot(client, identity.userId)); }

  lookup(identity: AgentIdentity, input: BeginAgentTurn): Promise<AgentTurn | null> {
    const digest = validateBegin(input);
    return inAgentTransaction(this.pool, identity, async client => {
      const row = (await client.query<TurnRow>('SELECT * FROM agent_runtime.turns WHERE user_id=$1 AND client_turn_id=$2',
        [identity.userId, input.clientTurnId])).rows[0];
      if (!row) return null;
      if (row.request_digest !== digest) throw new AgentStoreFailure('conflict');
      if (!(await client.query<{ valid: boolean }>('SELECT agent_runtime.person_session_valid() AS valid')).rows[0]?.valid) throw new AgentStoreFailure('lease_lost');
      return turnDto(row, false);
    });
  }

  begin(identity: AgentIdentity, input: BeginAgentTurn): Promise<AgentTurn> {
    const digest = validateBegin(input);
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      if (!(await client.query<{ valid: boolean }>('SELECT agent_runtime.person_session_valid() AS valid')).rows[0]?.valid) throw new AgentStoreFailure('lease_lost');
      const existing = (await client.query<TurnRow>('SELECT * FROM agent_runtime.turns WHERE user_id=$1 AND client_turn_id=$2',
        [identity.userId, input.clientTurnId])).rows[0];
      if (existing) {
        if (existing.request_digest !== digest) throw new AgentStoreFailure('conflict');
        return turnDto(existing, false);
      }
      const lease = (await client.query(`SELECT *,expires_at>clock_timestamp() AS valid FROM agent_runtime.audio_leases
        WHERE user_id=$1 FOR UPDATE`, [identity.userId])).rows[0];
      if (lease?.valid && lease.session_id !== identity.sessionId) throw new AgentStoreFailure('lease_busy');
      if (input.interruptedTurnId && !input.playback && (!lease || lease.turn_id !== input.interruptedTurnId)) throw new AgentStoreFailure('conflict');
      const previousTurn = lease ? (await client.query<{ status: TurnStatus; playback_status: string }>(
        'SELECT status,playback_status FROM agent_runtime.turns WHERE user_id=$1 AND id=$2', [identity.userId, lease.turn_id])).rows[0] : undefined;
      let recordedPlayback = false;
      if (input.playback && input.interruptedTurnId) {
        await client.query('SAVEPOINT attached_playback');
        try {
          await recordPlaybackTx(client, identity, input.interruptedTurnId, root.contextEpoch, root.generation, input.playback);
          recordedPlayback = true;
        } catch (error) {
          // Stale observations must not gate new speech; database failures still abort admission.
          if (!(error instanceof AgentStoreFailure) || !['lease_lost','invalid_input','not_found','conflict'].includes(error.code)) throw error;
          await client.query('ROLLBACK TO SAVEPOINT attached_playback');
        }
        await client.query('RELEASE SAVEPOINT attached_playback');
      }
      const outputPending = previousTurn?.status === 'active' || previousTurn?.status === 'completed' && previousTurn.playback_status === 'pending';
      // The predecessor field also carries a late completion receipt. That is not an interruption.
      const pendingPredecessor = lease?.session_id === identity.sessionId && outputPending ? lease.turn_id as string : null;
      const receiptForCurrent = recordedPlayback && input.interruptedTurnId === lease?.turn_id;
      let interruptedTurnId: string | null = pendingPredecessor;
      if (receiptForCurrent) interruptedTurnId = input.playback!.interrupted ? input.interruptedTurnId! : null;
      else if (!input.playback && input.interruptedTurnId) interruptedTurnId = input.interruptedTurnId;
      // Missing playback remains NULL. New user speech supersedes output; it never confirms that output was heard.
      await client.query(`UPDATE agent_runtime.turns SET status=CASE WHEN id=$2 THEN 'superseded' ELSE 'cancelled' END,
        finished_at=coalesce(finished_at,clock_timestamp()) WHERE user_id=$1
        AND (status='active' OR (id=$2 AND status IN ('completed','cancelled','superseded') AND playback_status IN ('pending','interrupted')))`, [identity.userId, interruptedTurnId]);
      const generation = lease?.valid ? root.generation : root.generation + 1;
      const nextId = randomUUID();
      // La pantalla actual va en las instrucciones de cada turno (placeOf), no se repite en el historial.
      const row = (await client.query<TurnRow>(`INSERT INTO agent_runtime.turns
        (user_id,conversation_id,session_id,client_turn_id,request_digest,context_epoch,generation,surface,interrupted_turn_id,id,ephemeral_screen)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`, [identity.userId, root.id, identity.sessionId, input.clientTurnId,
        digest, root.contextEpoch, generation, input.surface, interruptedTurnId, nextId,input.ephemeralScreen===true])).rows[0]!;
      // Al salir de MundoAzul con una meta no habló nadie: es contexto de la app, no un mensaje de la persona.
      if (input.trigger === 'companion_start') await client.query(`INSERT INTO agent_runtime.context_events(user_id,conversation_id,context_epoch,source_key,provenance,content)
        VALUES($1,$2,$3,$4,'app_activity',$5)`, [identity.userId, root.id, root.contextEpoch, `companion-start:${row.id}`,
        companionStartNote(input.companionGoal ?? '')]);
      else await client.query(`INSERT INTO agent_runtime.messages(user_id,conversation_id,turn_id,context_epoch,role,content)
        VALUES($1,$2,$3,$4,'user',$5)`, [identity.userId, root.id, row.id, root.contextEpoch, input.text]);
      await client.query(`UPDATE agent_runtime.job_deliveries d SET status='interrupted',completed_at=clock_timestamp(),
        heard_ms=t.heard_ms FROM agent_runtime.turns t WHERE d.user_id=$1 AND d.reentry_turn_id=$2
        AND t.id=d.reentry_turn_id AND t.user_id=d.user_id AND d.status IN ('reserved','started')`, [identity.userId, interruptedTurnId]);
      await client.query(`UPDATE agent_runtime.conversation_roots SET generation=$2,last_activity_at=clock_timestamp() WHERE user_id=$1`,
        [identity.userId, generation]);
      await client.query(`INSERT INTO agent_runtime.audio_leases(user_id,conversation_id,session_id,generation,context_epoch,turn_id,expires_at)
        VALUES($1,$2,$3,$4,$5,$6,clock_timestamp()+interval '90 seconds') ON CONFLICT(user_id) DO UPDATE SET
        conversation_id=excluded.conversation_id,session_id=excluded.session_id,generation=excluded.generation,
        context_epoch=excluded.context_epoch,turn_id=excluded.turn_id,expires_at=excluded.expires_at`,
      [identity.userId, root.id, identity.sessionId, generation, root.contextEpoch, row.id]);
      return turnDto(row, true);
    });
  }

  fence(identity: AgentIdentity, turn: AgentTurn): Promise<void> {
    return inAgentTransaction(this.pool, identity, async client => {
      const valid = await client.query(`SELECT 1 FROM agent_runtime.audio_leases l
        JOIN agent_runtime.turns t ON t.id=l.turn_id AND t.user_id=l.user_id
        JOIN agent_runtime.conversation_roots r ON r.user_id=l.user_id
        WHERE l.user_id=$1 AND l.turn_id=$2 AND l.session_id=$3 AND l.generation=$4 AND l.context_epoch=$5
          AND l.expires_at>clock_timestamp() AND r.context_epoch=l.context_epoch AND r.generation=l.generation AND t.status='active'
          AND agent_runtime.person_session_valid()`,
      [identity.userId, turn.id, identity.sessionId, turn.generation, turn.contextEpoch]);
      if (!valid.rowCount) throw new AgentStoreFailure('lease_lost');
    });
  }

  writeAssistant(identity: AgentIdentity, turn: AgentTurn, text: string, partial: boolean): Promise<void> {
    if(turn.ephemeralScreen)return Promise.resolve();
    if (!text.trim() || text.length > 8000) return Promise.reject(new AgentStoreFailure('invalid_input'));
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      // An admitted producer may settle its generated output after interruption, never in another epoch or session.
      const admitted = await client.query(`SELECT 1 FROM agent_runtime.turns WHERE user_id=$1 AND id=$2
        AND session_id=$3 AND generation=$4 AND context_epoch=$5`,
      [identity.userId, turn.id, identity.sessionId, turn.generation, root.contextEpoch]);
      if (!admitted.rowCount || turn.contextEpoch !== root.contextEpoch) throw new AgentStoreFailure('lease_lost');
      const inserted = await client.query(`INSERT INTO agent_runtime.messages(user_id,conversation_id,turn_id,context_epoch,role,content,is_partial)
        VALUES($1,$2,$3,$4,'assistant',$5,$6) ON CONFLICT(user_id,turn_id,role) DO NOTHING RETURNING id`,
      [identity.userId, turn.conversationId, turn.id, turn.contextEpoch, text, partial]);
      if (!inserted.rowCount) {
        const previous = (await client.query(`SELECT content,is_partial FROM agent_runtime.messages WHERE user_id=$1 AND turn_id=$2 AND role='assistant'`,
          [identity.userId, turn.id])).rows[0];
        if (previous?.content !== text || previous.is_partial !== partial) throw new AgentStoreFailure('conflict');
      }
    });
  }

  finish(identity: AgentIdentity, turn: AgentTurn, status: Exclude<TurnStatus, 'active'>): Promise<void> {
    return inAgentTransaction(this.pool, identity, async client => {
      await lockedRoot(client, identity.userId);
      const row = (await client.query<TurnRow>(`SELECT * FROM agent_runtime.turns WHERE user_id=$1 AND id=$2
        AND session_id=$3 AND generation=$4 FOR UPDATE`, [identity.userId, turn.id, identity.sessionId, turn.generation])).rows[0];
      if (!row) throw new AgentStoreFailure('not_found');
      if (row.status === 'superseded' || row.status === status) return;
      if (row.status !== 'active') throw new AgentStoreFailure('conflict');
      await client.query(`UPDATE agent_runtime.turns SET status=$3,finished_at=clock_timestamp() WHERE user_id=$1 AND id=$2`,
        [identity.userId, turn.id, status]);
    });
  }

  recordPlayback(identity: AgentIdentity, turnId: string, receipt: PlaybackReceipt): Promise<void> {
    requireAgentId(turnId);
    return inAgentTransaction(this.pool, identity, async client => {
      const root = await lockedRoot(client, identity.userId);
      if (!(await client.query<{ valid: boolean }>('SELECT agent_runtime.person_session_valid() AS valid')).rows[0]?.valid) throw new AgentStoreFailure('lease_lost');
      await recordPlaybackTx(client, identity, turnId, root.contextEpoch, root.generation, receipt);
    });
  }

  context(identity: AgentIdentity, tokens?: number) { return inAgentTransaction(this.pool, identity, async client => {
    const root = await lockedRoot(client, identity.userId);
    return readAgentContext(client, identity.userId, root, tokens);
  }); }
}
