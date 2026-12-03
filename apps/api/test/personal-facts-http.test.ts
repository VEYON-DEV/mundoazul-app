import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuth } from '../src/auth/auth.js';
import { registerAuthHttp } from '../src/auth/http.js';
import { SessionGuard } from '../src/auth/session.guard.js';
import { createOtpDelivery } from '../src/auth/otp-delivery.js';
import { loadEnv } from '../src/env.js';
import { AUTH, ENV } from '../src/tokens.js';
import { PersonalFactsController, PERSONAL_FACTS } from '../src/personalization/facts.controller.js';
import { PersonalFactStore } from '../src/personalization/fact-store.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase(), origin = 'http://localhost:3100';
const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_URL: origin,
  BETTER_AUTH_SECRET: 'x'.repeat(32), PERSONALIZATION_ENABLED: 'true' });
describe.runIf(database)('personal ficha real HTTP/Auth/PG without provider traffic', () => {
  let app: NestFastifyApplication, cookie: string, otherCookie: string, factId: string;
  const body = () => ({ operationId: randomUUID(), expectedRevision: 0, fact: { kind: 'available_minutes', value: 15 },
    source: { kind: 'manual' }, authorization: 'explicit_request' });
  const write = (payload: unknown, auth = cookie, source: string | undefined = origin) => app.inject({ method: 'POST',
    url: '/api/personalization/facts', headers: { cookie: auth, ...(source ? { origin: source } : {}) }, payload });
  beforeAll(async () => {
    await database!.migrate();
    const auth = createAuth(env, database!.db, createOtpDelivery(env));
    class TestModule {}
    Module({ controllers: [PersonalFactsController], providers: [SessionGuard, { provide: AUTH, useValue: auth },
      { provide: ENV, useValue: env }, { provide: PERSONAL_FACTS, useValue: new PersonalFactStore(database!.pool) }] })(TestModule);
    app = await NestFactory.create<NestFastifyApplication>(TestModule, new FastifyAdapter(), { logger: false });
    app.setGlobalPrefix('api'); registerAuthHttp(app.getHttpAdapter().getInstance(), auth, origin);
    await app.init(); await app.getHttpAdapter().getInstance().ready();
    const login = async () => {
      const result = await app.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', headers: { origin }, payload: {} });
      expect(result.statusCode).toBe(200);
      const cookies = result.headers['set-cookie'];
      return (Array.isArray(cookies) ? cookies : [String(cookies)]).map(value => value.split(';')[0]).join('; ');
    };
    cookie = await login(); otherCookie = await login();
  });
  afterAll(async () => { await app?.close(); await database?.pool.end(); });
  it('requires a real session and refuses foreign Origin or forged actor fields', async () => {
    expect((await app.inject({ url: '/api/personalization/facts' })).statusCode).toBe(401);
    expect((await write(body(), cookie, 'https://foreign.invalid')).statusCode).toBe(403);
    expect((await write({ ...body(), userId: 'other' })).statusCode).toBe(400);
    const switched = await app.inject({ method: 'POST', url: '/api/personalization/facts',
      headers: { cookie, 'x-mundoazul-session': 'a-different-session' }, payload: body() });
    expect(switched.statusCode).toBe(409); expect(switched.json().current).toBeUndefined();
  });
  it('saves a native no-Origin request with a private noncacheable receipt', async () => {
    const request = body(), result = await write(request, cookie, undefined);
    expect(result.statusCode).toBe(200); expect(result.headers['cache-control']).toBe('no-store');
    factId = result.json().snapshot.facts[0].id;
    expect(result.json()).toMatchObject({ applied: true, snapshot: { revision: 1 } });
    expect((await write(request)).json().applied).toBe(false);
  });
  it('returns current revision on conflict, while a different user sees an empty ficha', async () => {
    const stale = await write(body()); expect(stale.statusCode).toBe(409);
    expect(stale.json().current).toMatchObject({ revision: 1, facts: [{ id: factId }] });
    const other = await app.inject({ url: '/api/personalization/facts', headers: { cookie: otherCookie } });
    expect(other.json().facts).toEqual([]);
    const erased = await app.inject({ method: 'POST', url: '/api/personalization/facts/delete', headers: { cookie: otherCookie },
      payload: { operationId: randomUUID(), expectedRevision: 0, factId } });
    expect(erased.statusCode).toBe(404);
  });
  it('returns a definitive capacity error that permits changing or deleting existing data', async () => {
    const owner = (await app.inject({ url: '/api/auth/get-session', headers: { cookie } })).json().user.id;
    await database!.pool.query(`INSERT INTO personalization.personal_facts(user_id,fact_id,revision,alias,kind,value,source_kind,consent_mode)
      SELECT $1,gen_random_uuid(),1,'alergia-'||i,'allergy','{"name":"Fixture ficticia"}'::jsonb,'manual','explicit_request'
      FROM generate_series(2,64) i`, [owner]);
    await database!.pool.query('UPDATE personalization.person_state SET alias_sequence=64 WHERE user_id=$1', [owner]);
    const result = await write({ ...body(), expectedRevision: 1 });
    expect(result.statusCode).toBe(422); expect(result.json().code).toBe('fact_limit');
    const erased = await app.inject({ method: 'POST', url: '/api/personalization/facts/delete', headers: { cookie },
      payload: { operationId: randomUUID(), expectedRevision: 1, factId } });
    expect(erased.statusCode).toBe(200);
  });
});
