import type pg from 'pg';
import { lockedRoot } from '../agent-runtime/postgres/conversation-root.js';
import { AgentStoreFailure,type AgentIdentity,type AgentTurn } from '../agent-runtime/conversation/ports.js';

export async function personalTurnText(client:pg.PoolClient,identity:AgentIdentity,turn:AgentTurn):Promise<string>{
  const row=(await client.query(`SELECT m.content FROM agent_runtime.turns t
    JOIN agent_runtime.conversation_roots r ON r.user_id=t.user_id JOIN agent_runtime.messages m ON m.user_id=t.user_id AND m.turn_id=t.id AND m.role='user'
    WHERE t.user_id=$1 AND t.id=$2 AND t.session_id=$3 AND t.generation=$4 AND r.generation=t.generation
    AND t.context_epoch=r.context_epoch AND t.status='active' AND t.surface IN('app','companion')`,[identity.userId,turn.id,identity.sessionId,turn.generation])).rows[0];
  if(!row)throw new AgentStoreFailure('lease_lost');
  return row.content;
}

/** Called under the canonical person lock, before exposing personal domains to the model. */
export async function markPersonalContext(client: pg.PoolClient,userId: string) {
  const root=await lockedRoot(client,userId);
  await client.query(`INSERT INTO personalization.context_exposures(user_id,context_epoch) VALUES($1,$2)
    ON CONFLICT(user_id) DO UPDATE SET context_epoch=excluded.context_epoch`,[userId,root.contextEpoch]);
}

/**
 * Derived prose has no reliable field-level lineage. Retire the exposed conversational scope
 * conservatively; never ask a model to decide whether an old sentence still contains the datum.
 * Original user utterances remain historical records, excluded from subsequent model context.
 */
export async function retirePersonalContext(client: pg.PoolClient,userId: string): Promise<boolean> {
  return (await client.query<{retired:boolean}>('SELECT personalization.retire_context($1) AS retired',[userId])).rows[0]!.retired;
}
