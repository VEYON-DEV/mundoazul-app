import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuth } from '../src/auth/auth.js';
import { loadEnv } from '../src/env.js';
import { PersonalFactStore } from '../src/personalization/fact-store.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase(), origin = 'http://localhost:3102';

describe.runIf(database)('rejected auth linking preserves the source browser identity', () => {
  const pool = database?.pool!, owners: string[] = [];
  let code = '';
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'isolated', BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: 'local-test-secret-without-provider-keys', OTP_DELIVERY: 'disabled' });
  const auth = database ? createAuth(env, database.db, { send: async (_phone, value) => { code = value; } }) : null;
  const post = (path: string, body: unknown, cookie = '') => auth!.handler(new Request(`${origin}/api/auth/${path}`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
  }));
  beforeAll(async () => { await database!.migrate(); });
  afterAll(async () => {
    for (const id of owners) await pool.query('DELETE FROM public."user" WHERE id=$1', [id]);
    await pool.end();
  });

  it.each([64, 65])('links exactly128 facts but preserves the source identity on rejection (target=%i)', async targetCount => {
    const login = await post('sign-in/anonymous', {});
    expect(login.status).toBe(200);
    const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    const source = (await login.json()).user.id as string;
    const target = randomUUID(), phone = `+5190000000${targetCount - 63}`; owners.push(source, target);
    await pool.query('INSERT INTO public."user"(id,name,email,phone_number,phone_number_verified,is_anonymous) VALUES($1,$1,$2,$3,true,false)',
      [target, `${target}@example.invalid`, phone]);
    const identity = (await (await auth!.handler(new Request(`${origin}/api/auth/get-session`, { headers: { cookie } }))).json());
    await new PersonalFactStore(pool).write({ userId: source, sessionId: identity.session.id }, {
      operationId: randomUUID(), expectedRevision: 0, fact: { kind: 'allergy', value: { name: 'Fixture ficticia' } },
      source: { kind: 'manual' }, authorization: 'explicit_request',
    });
    await pool.query('INSERT INTO personalization.person_state(user_id,alias_sequence) VALUES($1,$2)', [target, targetCount]);
    await pool.query('UPDATE personalization.person_state SET alias_sequence=64 WHERE user_id=$1', [source]);
    for (const [owner, start, end] of [[source, 2, 64], [target, 1, targetCount]] as const) {
      await pool.query(`INSERT INTO personalization.personal_facts(user_id,fact_id,revision,alias,kind,value,source_kind,consent_mode)
        SELECT $1,gen_random_uuid(),1,'alergia-'||i,'allergy','{"name":"Fixture ficticia"}'::jsonb,'manual','explicit_request'
        FROM generate_series($2::int,$3::int) i`, [owner, start, end]);
    }
    expect((await post('phone-number/send-otp', { phoneNumber: phone }, cookie)).status).toBe(200);
    const response = await post('phone-number/verify', { phoneNumber: phone, code }, cookie);
    if (targetCount === 64) {
      expect(response.status).toBe(200);
      const linkedCookie = response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
      const current = await auth!.handler(new Request(`${origin}/api/auth/get-session`, { headers: { cookie: linkedCookie } }));
      expect((await current.json()).user.id).toBe(target);
      expect((await pool.query('SELECT count(*)::int AS n FROM personalization.personal_facts WHERE user_id=$1', [target])).rows[0].n).toBe(128);
      expect((await pool.query('SELECT 1 FROM public."user" WHERE id=$1', [source])).rowCount).toBe(0);
      return;
    }
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'PERSONAL_FICHA_MERGE_LIMIT' });
    expect(response.headers.getSetCookie()).toHaveLength(0);
    const current = await auth!.handler(new Request(`${origin}/api/auth/get-session`, { headers: { cookie } }));
    expect((await current.json()).user.id).toBe(source);
    expect((await pool.query('SELECT count(*)::int AS n FROM public.session WHERE user_id=$1', [target])).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM personalization.personal_facts WHERE user_id IN ($1,$2)', [source, target])).rows[0].n).toBe(129);
  });
});
