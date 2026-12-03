import type pg from 'pg';
import type { AgentIdentity } from '../conversation/ports.js';

/** Each operation releases SQL before provider, streaming, audio or worker I/O. */
export async function inAgentTransaction<T>(pool: pg.Pool, identity: AgentIdentity,
  action: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('role','mundoazul_app',true),set_config('app.user_id',$1,true),set_config('app.session_id',$2,true)", [identity.userId, identity.sessionId]);
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
