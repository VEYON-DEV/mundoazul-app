import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/env.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { AgentJobStore } from '../src/agent-runtime/postgres/jobs.js';
import { AgentMemoryStore } from '../src/agent-runtime/postgres/memory.js';
import { runtimeDefaults, runtimeCredentials, INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const identity = { userId: 'agent-job-owner', sessionId: 'agent-job-session' };
const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'fixture', BETTER_AUTH_SECRET: 'x'.repeat(32), BETTER_AUTH_URL: 'http://localhost' });

describe.runIf(database)('durable agent jobs on PostgreSQL', () => {
  const pool = database?.pool!;
  const conversations = new AgentConversationStore(pool);
  const runtime = new AgentRuntimeStore(pool, runtimeCredentials(env), INSTALLED_AGENT_TOOLS);
  const jobs = new AgentJobStore(pool);
  beforeAll(async () => {
    await database!.migrate();
    await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING', [identity.userId, 'jobs@agent.invalid']);
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [identity.sessionId, identity.userId]);
    await runtime.seed(runtimeDefaults(env));
  });
  beforeEach(async () => { await pool.query('TRUNCATE agent_runtime.conversations CASCADE'); });
  afterAll(async () => { await pool.end(); });
  async function enqueue(call: string) {
    const turn = await conversations.begin(identity, { clientTurnId: randomUUID(), text: 'Prepara una explicación', surface: 'app' });
    return { turn, job: await jobs.enqueue(identity, turn, await runtime.readForTurn(identity), call, 'Explicación de prueba', 'Un tema no clínico') };
  }
  it('deduplicates intent and bounds leases globally across worker instances', async () => {
    const first = await enqueue('same-call');
    const repeated = await jobs.enqueue(identity, first.turn, await runtime.readForTurn(identity), 'same-call', 'Explicación de prueba', 'Un tema no clínico');
    expect(repeated.id).toBe(first.job.id);
    expect(first.job.alias).toMatch(/^explicacion-\d+$/);
    await enqueue('second-call'); await enqueue('third-call');
    const claims = await Promise.all([jobs.claim(randomUUID()), jobs.claim(randomUUID()), jobs.claim(randomUUID())]);
    expect(claims.filter(Boolean)).toHaveLength(2);
    expect(new Set(claims.filter(Boolean).map(claim => claim!.id)).size).toBe(2);
  });
  it('settles domain state, result event and delivery together exactly once', async () => {
    await enqueue('finish-call');
    const claim = (await jobs.claim(randomUUID()))!;
    expect(await jobs.complete(claim, { result: 'La explicación quedó lista.' })).toBe(true);
    expect(await jobs.complete(claim, { result: 'No se debe repetir.' })).toBe(false);
    expect((await pool.query('SELECT * FROM agent_runtime.job_events')).rowCount).toBe(1);
    expect((await pool.query('SELECT * FROM agent_runtime.job_deliveries')).rowCount).toBe(2);
    expect((await pool.query('SELECT * FROM agent_runtime.context_events')).rows[0].provenance).toBe('server_event');
    expect((await pool.query("SELECT * FROM agent_runtime.messages WHERE role='user'")).rowCount).toBe(1);
  });
  it('notifies after playback only when a voice delivery actually waits', async () => {
    const listener = await pool.connect(), received: string[] = [];
    const notified = (event: { payload?: string }) => { if (event.payload === identity.userId) received.push(event.payload); };
    listener.on('notification', notified);
    await listener.query('LISTEN mundoazul_agent_events');
    const drain = async () => { await listener.query('SELECT 1'); await new Promise<void>(resolve => setImmediate(resolve)); };
    try {
      const first = await conversations.begin(identity, { clientTurnId: randomUUID(), text: 'Solo conversemos', surface: 'app' });
      await conversations.writeAssistant(identity, first, 'Aquí estoy.', false); await conversations.finish(identity, first, 'completed');
      await conversations.recordPlayback(identity, first.id, { heardMs: 400, interrupted: false });
      await drain(); expect(received).toEqual([]);
      const { turn } = await enqueue('pending-voice-notice');
      await conversations.writeAssistant(identity, turn, 'Lo preparo.', false); await conversations.finish(identity, turn, 'completed');
      const claim = (await jobs.claim(randomUUID()))!;
      await jobs.complete(claim, { result: 'La explicación está lista.' });
      await drain(); received.length = 0;
      await conversations.recordPlayback(identity, turn.id, { heardMs: 500, interrupted: false });
      await drain(); expect(received).toEqual([identity.userId]);
    } finally { listener.removeListener('notification', notified); listener.release(true); }
  });

  it('rejects stale commits after cancellation, epoch change and worker lease expiration without replaying', async () => {
    const { job } = await enqueue('cancel-call');
    const claim = (await jobs.claim(randomUUID()))!;
    expect(await jobs.cancel(identity, claim.contextEpoch, job.alias)).toBe(job.id);
    expect(await jobs.complete(claim, { result: 'No publicar' })).toBe(false);
    await enqueue('lost-worker');
    const lost = (await jobs.claim(randomUUID()))!;
    await pool.query("UPDATE agent_runtime.jobs SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1", [lost.id]);
    await jobs.sweep();
    expect((await pool.query('SELECT status FROM agent_runtime.jobs WHERE id=$1', [lost.id])).rows[0].status).toBe('unknown');
    expect(await jobs.claim(randomUUID())).toBeNull();
    expect(await jobs.complete(lost, { result: 'No publicar' })).toBe(false);
    await enqueue('new-epoch'); const stale = (await jobs.claim(randomUUID()))!;
    await pool.query('UPDATE agent_runtime.conversation_roots SET context_epoch=context_epoch+1 WHERE user_id=$1', [identity.userId]);
    expect(await jobs.complete(stale, { result: 'No publicar' })).toBe(false);
  });
  it('keeps curator idle eligibility separate from checkpoint token pressure', async () => {
    const { turn } = await enqueue('curator-source');
    await jobs.cancel(identity, turn.contextEpoch, (await jobs.list(identity, turn.contextEpoch))[0]!.alias as string);
    await conversations.finish(identity, turn, 'completed');
    const memory = new AgentMemoryStore(pool);
    await memory.scheduleCurator(identity, turn, await runtime.readForTurn(identity));
    expect(await jobs.claim(randomUUID())).toBeNull();
    await pool.query("UPDATE agent_runtime.conversation_roots SET last_activity_at=clock_timestamp()-interval '601 seconds' WHERE user_id=$1", [identity.userId]);
    await pool.query("UPDATE agent_runtime.jobs SET run_after=clock_timestamp()-interval '1 second' WHERE kind='memory.curate'");
    expect((await jobs.claim(randomUUID()))?.kind).toBe('memory.curate');
    expect((await pool.query('SELECT * FROM agent_runtime.checkpoints')).rowCount).toBe(0);
  });
});
