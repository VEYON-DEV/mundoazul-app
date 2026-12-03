import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/env.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { runtimeDefaults, runtimeCredentials, INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
describe.runIf(database)('immutable operational history and account erasure', () => {
  const pool = database?.pool!;
  beforeAll(async () => {
    await database!.migrate();
    const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'unused', BETTER_AUTH_URL: 'http://localhost:3100', BETTER_AUTH_SECRET: 'x'.repeat(32) });
    await new AgentRuntimeStore(pool, runtimeCredentials(env), INSTALLED_AGENT_TOOLS).seed(runtimeDefaults(env));
  });
  afterAll(async () => { await pool.end(); });
  it('permits only referential anonymization after deletion, never direct audit/config rewriting', async () => {
    const client = await pool.connect();
    await client.query('BEGIN');
    // Each intentionally rejected statement needs its own savepoint; the fixture itself rolls back.
    const rejectRewrite = async (query: string, parameters?: unknown[]) => {
      await client.query('SAVEPOINT rejected_rewrite');
      try { await expect(client.query(query, parameters)).rejects.toThrow('immutable_runtime_provenance'); }
      finally { await client.query('ROLLBACK TO SAVEPOINT rejected_rewrite'); }
    };
    try {
      const owner = `erasure-${randomUUID()}`;
      await client.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2)', [owner, `${owner}@agent.invalid`]);
      const version = (await client.query(`INSERT INTO agent_runtime.runtime_versions(revision,digest,configuration,operator_id,reason)
        SELECT (SELECT max(revision)+1 FROM agent_runtime.runtime_versions),digest,configuration,$1,'Prueba de borrado'
        FROM agent_runtime.runtime_configuration RETURNING revision`, [owner])).rows[0].revision;
      const audit = (await client.query(`INSERT INTO agent_runtime.ops_audit_events(operator_id,action,target) VALUES($1,'erasure.test','synthetic') RETURNING id`, [owner])).rows[0].id;
      await rejectRewrite('UPDATE agent_runtime.runtime_versions SET operator_id=NULL WHERE revision=$1', [version]);
      await rejectRewrite("UPDATE agent_runtime.ops_audit_events SET details='{\"rewritten\":true}' WHERE id=$1", [audit]);
      await client.query('DELETE FROM public."user" WHERE id=$1', [owner]);
      expect((await client.query('SELECT operator_id,reason FROM agent_runtime.runtime_versions WHERE revision=$1', [version])).rows[0])
        .toEqual({ operator_id: null, reason: 'Prueba de borrado' });
      expect((await client.query('SELECT operator_id,action FROM agent_runtime.ops_audit_events WHERE id=$1', [audit])).rows[0])
        .toEqual({ operator_id: null, action: 'erasure.test' });
      await rejectRewrite('DELETE FROM agent_runtime.ops_audit_events WHERE id=$1', [audit]);
      await rejectRewrite("UPDATE agent_runtime.rate_cards SET remote_id='changed' WHERE id=(SELECT id FROM agent_runtime.rate_cards LIMIT 1)");
    } finally { await client.query('ROLLBACK'); client.release(); }
  });
});
