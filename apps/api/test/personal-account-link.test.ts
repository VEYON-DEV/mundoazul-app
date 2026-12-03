import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PersonalFactStore } from '../src/personalization/fact-store.js';
import { moveAnonymousData } from '../src/me/link-account.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const source = { userId: 'personal-anonymous', sessionId: 'personal-anonymous-session' };
const target = { userId: 'personal-permanent', sessionId: 'personal-permanent-session' };
const write = (name: string, expectedRevision = 0, operationId = randomUUID()) => ({ operationId, expectedRevision,
  fact: { kind: 'allergy' as const, value: { name } }, source: { kind: 'manual' as const }, authorization: 'explicit_request' as const });

describe.runIf(database)('personal ownership follows the canonical trusted auth link', () => {
  const pool = database?.pool!, store = new PersonalFactStore(pool);
  beforeAll(async () => { await database!.migrate(); });
  beforeEach(async () => {
    await pool.query('TRUNCATE personalization.person_state,personalization.personal_facts,personalization.personal_operations,agent_runtime.conversations CASCADE');
    for (const [identity, anonymous] of [[source, true], [target, false]] as const) {
      await pool.query(`INSERT INTO public."user"(id,name,email,is_anonymous) VALUES($1,$1,$2,$3)
        ON CONFLICT(id) DO UPDATE SET is_anonymous=excluded.is_anonymous`, [identity.userId, `${identity.userId}@example.invalid`, anonymous]);
      await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
        ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [identity.sessionId, identity.userId]);
    }
  });
  afterAll(async () => { await pool.end(); });

  it('preserves facts, receipts and events through linking and deletion of the anonymous account', async () => {
    const original = write('Dato A');
    const first = await store.write(source, original);
    await store.write(source, write('Dato B', 1));
    const existing = await store.write(target, write('Dato C'));
    // No inference flag parameter: persistence survives even when inference has been disabled.
    await moveAnonymousData(database!.db, source.userId, target.userId);
    await pool.query('DELETE FROM public."user" WHERE id=$1', [source.userId]);
    const merged = await store.read(target);
    expect(merged.revision).toBe(3); expect(merged.facts).toHaveLength(3);
    expect(new Set(merged.facts.map(fact => fact.alias)).size).toBe(3);
    expect(merged.facts.find(fact => fact.id === existing.snapshot.facts[0]!.id)?.alias).toBe('alergia-1');
    expect(merged.facts.find(fact => fact.id === first.snapshot.facts[0]!.id)?.value).toEqual({ name: 'Dato A' });
    expect((await store.write(target, original)).applied).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS n FROM personalization.personal_operations WHERE user_id=$1', [target.userId])).rows[0].n).toBe(3);
    expect((await pool.query('SELECT count(*)::int AS n FROM agent_runtime.context_events WHERE user_id=$1', [target.userId])).rows[0].n).toBe(3);
  });
  it('rolls back conversation authority and all ficha rows if receipt identifiers conflict', async () => {
    const operationId = randomUUID();
    await store.write(source, write('Dato A', 0, operationId));
    await store.write(target, write('Dato B', 0, operationId));
    await expect(moveAnonymousData(database!.db, source.userId, target.userId)).rejects.toThrow();
    expect((await store.read(source)).facts[0]?.value).toEqual({ name: 'Dato A' });
    expect((await store.read(target)).facts[0]?.value).toEqual({ name: 'Dato B' });
  });
  it('moves conversation provenance together with its turn instead of dropping the source reference', async () => {
    const conversations = new AgentConversationStore(pool);
    const turn = await conversations.begin(source, { clientTurnId: randomUUID(), text: 'Anota este dato de prueba.', surface: 'app' });
    await store.write(source, { ...write('Declaración de prueba'), source: { kind: 'conversation', turnId: turn.id } });
    await moveAnonymousData(database!.db, source.userId, target.userId);
    await pool.query('DELETE FROM public."user" WHERE id=$1', [source.userId]);
    expect((await store.read(target)).facts[0]?.source).toEqual({ kind: 'conversation', turnId: turn.id });
  });
  it('accepts exactly 128 facts and preserves identifiers, aliases and receipts', async () => {
    const original = write('Origen');
    await store.write(source, original); await store.write(target, write('Destino'));
    for (const identity of [source, target]) {
      await pool.query(`INSERT INTO personalization.personal_facts(user_id,fact_id,revision,alias,kind,value,source_kind,consent_mode)
        SELECT $1,gen_random_uuid(),1,'alergia-'||i,'allergy','{"name":"Fixture ficticia"}'::jsonb,'manual','explicit_request'
        FROM generate_series(2,64) i`, [identity.userId]);
      await pool.query('UPDATE personalization.person_state SET alias_sequence=64 WHERE user_id=$1', [identity.userId]);
    }
    const before = [...(await store.read(source)).facts, ...(await store.read(target)).facts];
    await moveAnonymousData(database!.db, source.userId, target.userId);
    const merged = await store.read(target);
    expect(merged.facts).toHaveLength(128);
    expect(new Set(merged.facts.map(fact => fact.alias)).size).toBe(128);
    expect(merged.facts.map(fact => fact.id).sort()).toEqual(before.map(fact => fact.id).sort());
    expect((await store.write(target, original)).applied).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS n FROM personalization.personal_operations WHERE user_id=$1', [target.userId])).rows[0].n).toBe(2);
    expect((await pool.query('SELECT expires_at>clock_timestamp() AS active FROM public.session WHERE id=$1', [source.sessionId])).rows[0].active).toBe(false);
  });
  it('rejects an oversized merge atomically without deleting values or expiring the source session', async () => {
    await store.write(source, write('Origen')); await store.write(target, write('Destino'));
    for (const [identity, count] of [[source, 64], [target, 65]] as const) {
      await pool.query(`INSERT INTO personalization.personal_facts(user_id,fact_id,revision,alias,kind,value,source_kind,consent_mode)
        SELECT $1,gen_random_uuid(),1,'alergia-'||i,'allergy','{"name":"Fixture ficticia"}'::jsonb,'manual','explicit_request'
        FROM generate_series(2,$2) i`, [identity.userId, count]);
      await pool.query('UPDATE personalization.person_state SET alias_sequence=$2 WHERE user_id=$1', [identity.userId, count]);
    }
    await expect(moveAnonymousData(database!.db, source.userId, target.userId)).rejects.toMatchObject({ cause: { message: 'personal_merge_limit' } });
    expect((await store.read(source)).facts).toHaveLength(64);
    expect((await store.read(target)).facts).toHaveLength(65);
  });
  it('keeps both conflicting preferences visible and prevents app-role cross-owner invocation', async () => {
    for (const [identity, value] of [[source, 'walking'], [target, 'avoid_exercise']] as const) {
      await store.write(identity, { ...write('unused'), fact: { kind: 'mobility', value } });
    }
    await moveAnonymousData(database!.db, source.userId, target.userId);
    expect((await store.read(target)).facts.filter(fact => fact.kind === 'mobility').map(fact => fact.value).sort())
      .toEqual(['avoid_exercise', 'walking']);
    expect((await pool.query(`SELECT has_function_privilege('mundoazul_app','personalization.link_persons(text,text)','EXECUTE') AS can_link`)).rows[0].can_link).toBe(false);
    await expect(moveAnonymousData(database!.db, target.userId, source.userId)).rejects.toThrow();
  });
});
