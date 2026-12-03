import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PersonalFactStore } from '../src/personalization/fact-store.js';
import { inAgentTransaction } from '../src/agent-runtime/postgres/transaction.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const person = { userId: 'personal-one', sessionId: 'personal-session-one' };
const stranger = { userId: 'personal-two', sessionId: 'personal-session-two' };
const write = (expectedRevision = 0) => ({ operationId: randomUUID(), expectedRevision,
  fact: { kind: 'allergy' as const, value: { name: 'Penicilina' } }, source: { kind: 'manual' as const }, authorization: 'confirmed_proposal' as const });

describe.runIf(database)('personal ficha with real PG and no model calls', () => {
  const pool = database?.pool!, store = new PersonalFactStore(pool);
  beforeAll(async () => {
    await database!.migrate();
    for (const identity of [person, stranger]) {
      await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING', [identity.userId, `${identity.userId}@example.invalid`]);
    }
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE personalization.person_state,personalization.personal_facts,personalization.personal_operations,agent_runtime.conversations CASCADE');
    for (const identity of [person, stranger]) await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at)
      VALUES($1,$1,$2,clock_timestamp()+interval '1 hour') ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [identity.sessionId, identity.userId]);
  });
  afterAll(async () => { await pool.end(); });

  it('commits the confirmed declaration and one silent event atomically, with no values copied to receipts', async () => {
    const request = write(), result = await store.write(person, request);
    expect(result).toMatchObject({ applied: true, snapshot: { revision: 1, facts: [{ alias: 'alergia-1', kind: 'allergy', value: { name: 'Penicilina' } }] } });
    const event = (await pool.query('SELECT content FROM agent_runtime.context_events WHERE user_id=$1', [person.userId])).rows;
    expect(event).toHaveLength(1); expect(JSON.stringify(event)).not.toContain('Penicilina');
    expect((await pool.query('SELECT count(*)::int AS n FROM agent_runtime.turns WHERE user_id=$1', [person.userId])).rows[0].n).toBe(0);
    expect((await store.write(person, request)).applied).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS n FROM agent_runtime.context_events WHERE user_id=$1', [person.userId])).rows[0].n).toBe(1);
    await expect(store.write(person, { ...request, fact: { kind: 'allergy', value: { name: 'Otra' } } })).rejects.toMatchObject({ code: 'operation_conflict' });
  });
  it('accepts one concurrent revision and preserves the other as a conflict', async () => {
    const attempts = await Promise.allSettled([store.write(person, write()), store.write(person, write())]);
    expect(attempts.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.find(result => result.status === 'rejected')).toMatchObject({ reason: { code: 'conflict' } });
    expect((await store.read(person)).facts).toHaveLength(1);
  });
  it('corrects the declared value while erasing superseded values and their recoverable digests', async () => {
    const original = write(), first = await store.write(person, original), factId = first.snapshot.facts[0]!.id;
    const correction = await store.write(person, { ...write(1), factId, fact: { kind: 'allergy', value: { name: 'Corrección ficticia' } } });
    expect(correction.snapshot.facts[0]?.value).toEqual({ name: 'Corrección ficticia' });
    expect(correction.snapshot.facts[0]?.authorization).toBe('explicit_request');
    const past = (await pool.query('SELECT value,source_turn_id FROM personalization.personal_facts WHERE user_id=$1 AND superseded_at IS NOT NULL', [person.userId])).rows;
    expect(past).toEqual([{ value: null, source_turn_id: null }]);
    const receipts = (await pool.query('SELECT request_digest FROM personalization.personal_operations WHERE user_id=$1 ORDER BY resulting_revision', [person.userId])).rows;
    expect(receipts[0].request_digest).toBeNull(); expect(receipts[1].request_digest).toMatch(/^[a-f0-9]{64}$/);
    expect((await store.write(person, original)).snapshot.facts[0]?.value).toEqual({ name: 'Corrección ficticia' });
  });
  it('keeps idempotency after a conversation event is erased', async () => {
    const request = write(); await store.write(person, request);
    await inAgentTransaction(pool, person, client => client.query('DELETE FROM agent_runtime.context_events WHERE user_id=$1', [person.userId]));
    expect((await pool.query('SELECT event_id FROM personalization.personal_operations WHERE user_id=$1', [person.userId])).rows[0].event_id).toBeNull();
    expect((await store.write(person, request)).applied).toBe(false);
    expect((await store.read(person)).facts).toHaveLength(1);
  });
  it('distinguishes an existing singleton declaration from a stale revision and permits explicit correction', async () => {
    const request = { ...write(), fact: { kind: 'available_minutes', value: 15 } };
    const saved = await store.write(person, request);
    await expect(store.write(person, { ...request, operationId: randomUUID(), expectedRevision: 1 })).rejects.toMatchObject({ code: 'already_declared' });
    expect((await store.write(person, { ...request, operationId: randomUUID(), expectedRevision: 1, factId: saved.snapshot.facts[0]!.id,
      fact: { kind: 'available_minutes', value: 20 } })).snapshot.facts[0]?.value).toBe(20);
  });
  it('scrubs every historical value on deletion and an old retry cannot resurrect it', async () => {
    const original = write(), first = await store.write(person, original), factId = first.snapshot.facts[0]!.id;
    await store.write(person, { ...write(1), factId, fact: { kind: 'allergy', value: { name: 'Amoxicilina' } } });
    const removed = await store.remove(person, { operationId: randomUUID(), expectedRevision: 2, factId });
    expect(removed.snapshot).toMatchObject({ revision: 3, facts: [] });
    const history = (await pool.query('SELECT value,deleted,source_turn_id FROM personalization.personal_facts WHERE user_id=$1', [person.userId])).rows;
    expect(history).toHaveLength(3); expect(history.every(row => row.value === null && row.deleted && row.source_turn_id === null)).toBe(true);
    const receipts = (await pool.query('SELECT request_digest FROM personalization.personal_operations WHERE user_id=$1 AND fact_id=$2', [person.userId, factId])).rows;
    expect(receipts.every(row => row.request_digest === null)).toBe(true);
    expect((await store.write(person, original)).snapshot.facts).toEqual([]);
    expect((await store.write(person, { ...original, fact: { kind: 'allergy', value: { name: 'Reutilización del identificador retirado' } } })).snapshot.facts).toEqual([]);
    await expect(store.write(person, { ...write(3), factId })).rejects.toMatchObject({ code: 'not_found' });
  });
  it('isolates people at RLS and service boundaries, including source turns and session ownership', async () => {
    const saved = await store.write(person, write()), factId = saved.snapshot.facts[0]!.id;
    expect((await store.read(stranger)).facts).toEqual([]);
    await expect(store.remove(stranger, { operationId: randomUUID(), expectedRevision: 0, factId })).rejects.toMatchObject({ code: 'not_found' });
    expect(await inAgentTransaction(pool, stranger, async client => (await client.query('SELECT * FROM personalization.personal_facts')).rows)).toEqual([]);
    await expect(store.write({ ...person, sessionId: stranger.sessionId }, write(1))).rejects.toMatchObject({ code: 'session_expired' });
    await expect(store.write(person, { ...write(1), source: { kind: 'conversation', turnId: randomUUID() } })).rejects.toMatchObject({ code: 'invalid_input' });
    expect((await store.read(person)).revision).toBe(1);
  });
  it('rejects inferred, arbitrary and oversized attributes before any persistence', async () => {
    await expect(store.write(person, { ...write(), source: { kind: 'photo' } })).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(store.write(person, { ...write(), fact: { kind: 'diagnosis', value: 'Inventado' } })).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(store.write(person, { ...write(), fact: { kind: 'allergy', value: { name: 'x'.repeat(201) } } })).rejects.toMatchObject({ code: 'invalid_input' });
    expect((await store.read(person)).revision).toBe(0);
  });
  it('rejects the active-fact capacity as definitive and still permits deletion', async () => {
    const first = await store.write(person, write());
    await pool.query(`INSERT INTO personalization.personal_facts(user_id,fact_id,revision,alias,kind,value,source_kind,consent_mode)
      SELECT $1,gen_random_uuid(),1,'alergia-'||i,'allergy','{"name":"Fixture ficticia"}'::jsonb,'manual','explicit_request'
      FROM generate_series(2,64) i`, [person.userId]);
    await pool.query('UPDATE personalization.person_state SET alias_sequence=64 WHERE user_id=$1', [person.userId]);
    await expect(store.write(person, write(1))).rejects.toMatchObject({ code: 'fact_limit' });
    expect((await store.remove(person, { operationId: randomUUID(), expectedRevision: 1, factId: first.snapshot.facts[0]!.id })).snapshot.facts).toHaveLength(63);
  });
  it('distinguishes the temporary write rate limit from capacity and creates no receipt on rejection', async () => {
    for (let revision = 0; revision < 30; revision++) await store.write(person, write(revision));
    await expect(store.write(person, write(30))).rejects.toMatchObject({ code: 'rate_limit' });
    expect((await store.read(person)).revision).toBe(30);
    expect((await pool.query('SELECT count(*)::int AS count FROM personalization.personal_operations WHERE user_id=$1', [person.userId])).rows[0].count).toBe(30);
  });
  it('removes ficha versions and receipts when the owning account is deleted', async () => {
    await store.write(person, write());
    await pool.query('DELETE FROM public."user" WHERE id=$1', [person.userId]);
    for (const table of ['person_state','personal_facts','personal_operations']) {
      expect((await pool.query(`SELECT 1 FROM personalization.${table} WHERE user_id=$1`, [person.userId])).rowCount).toBe(0);
    }
  });
});
