import type pg from 'pg';
import { AgentStoreFailure, type ConversationRoot } from '../conversation/ports.js';

/** Account-row equivalent of Peluchia: serialize only short persistence operations. */
export async function lockedRoot(client: pg.PoolClient, userId: string): Promise<ConversationRoot> {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||$1,0))", [userId]);
  let root = (await client.query('SELECT * FROM agent_runtime.conversation_roots WHERE user_id=$1 FOR UPDATE', [userId])).rows[0];
  if (!root) {
    const person = await client.query('SELECT id FROM public."user" WHERE id=$1', [userId]);
    if (!person.rowCount) throw new AgentStoreFailure('not_found');
    const conversation = (await client.query('INSERT INTO agent_runtime.conversations(user_id) VALUES($1) RETURNING id', [userId])).rows[0];
    root = (await client.query(`INSERT INTO agent_runtime.conversation_roots(user_id,conversation_id)
      VALUES($1,$2) RETURNING *`, [userId, conversation.id])).rows[0];
  }
  return { id: root.conversation_id as string, contextEpoch: Number(root.context_epoch), generation: Number(root.generation), timeZone: root.time_zone as string };
}
