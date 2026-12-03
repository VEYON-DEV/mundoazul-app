import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AgentNotifications } from '../src/agent-runtime/postgres/notifications.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
describe.runIf(database)('PostgreSQL readiness scope and revoked sessions', () => {
  const pool = database?.pool!;
  const notifications = new AgentNotifications(pool, () => {});
  const person = { userId: `notify-${randomUUID()}`, sessionId: `notify-${randomUUID()}` };
  beforeAll(async () => {
    await database!.migrate();
    await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2)', [person.userId, `${person.userId}@agent.invalid`]);
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')`,
      [person.sessionId, person.userId]);
    await notifications.start();
  });
  afterAll(async () => { await notifications.close(); await pool.end(); });
  it('does not expose foreign notifications and terminates the stream after session revocation', async () => {
    const abort = new AbortController(), stream = notifications.watch(person, abort.signal);
    const next = stream.next();
    await pool.query("SELECT pg_notify('mundoazul_agent_events','another-person')");
    await pool.query("SELECT pg_notify('mundoazul_agent_events',$1)", [person.userId]);
    expect(await next).toEqual({ value: { type: 'ready' }, done: false });
    await pool.query('UPDATE public.session SET expires_at=clock_timestamp() WHERE id=$1', [person.sessionId]);
    const revoked = stream.next();
    await pool.query("SELECT pg_notify('mundoazul_agent_events',$1)", [person.userId]);
    await expect(revoked).rejects.toMatchObject({ code: 'lease_lost' });
    abort.abort();
  });
});
