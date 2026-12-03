import type pg from 'pg';
import type { AgentIdentity } from '../conversation/ports.js';
import { RuntimeConfigurationFailure } from '../runtime/validation.js';

export async function inOpsTransaction<T>(pool: pg.Pool, identity: AgentIdentity, admin: boolean,
  action: (client: pg.PoolClient, role: 'viewer' | 'admin') => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('role','mundoazul_ops',true),set_config('app.ops_user_id',$1,true),
      set_config('app.ops_session_id',$2,true)`, [identity.userId, identity.sessionId]);
    const role = (await client.query<{ role: 'viewer' | 'admin' | null }>('SELECT agent_runtime.ops_role() AS role')).rows[0]?.role;
    if (!role || (admin && role !== 'admin')) throw new RuntimeConfigurationFailure('forbidden');
    const result = await action(client, role);
    await client.query('COMMIT');
    return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
