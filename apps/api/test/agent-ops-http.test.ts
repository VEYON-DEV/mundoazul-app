import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/env.js';
import { createAuth } from '../src/auth/auth.js';
import { registerAuthHttp } from '../src/auth/http.js';
import { createOtpDelivery } from '../src/auth/otp-delivery.js';
import { AUTH } from '../src/tokens.js';
import { SessionGuard } from '../src/auth/session.guard.js';
import { OpsSessionGuard } from '../src/agent-runtime/http/ops-guard.js';
import { AgentOpsController } from '../src/agent-runtime/http/ops.controller.js';
import { AGENT_COMPONENTS, composeAgentRuntime } from '../src/agent-runtime/composition.js';
import { provisionOpsOperator } from '../src/agent-runtime/ops-provision.js';
import { AgentModelProbe } from '../src/agent-runtime/runtime/probe.js';
import type { StepModel } from '../src/agent-runtime/engine/model.js';
import { AgentTrace } from '../src/agent-runtime/postgres/trace.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase(), origin = 'http://ops.test';
const password = 'synthetic-only-ops-password';
const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_URL: 'http://localhost:3100',
  BETTER_AUTH_SECRET: 'x'.repeat(32), AGENT_RUNTIME_ENABLED: 'true', OPS_PUBLIC_URL: origin,
  ANTHROPIC_API_KEY: 'synthetic-unused', GOOGLE_GENERATIVE_AI_API_KEY: 'synthetic-unused', GROQ_API_KEY: 'synthetic-unused', FISH_AUDIO_API_KEY: 'synthetic-unused' });

describe.runIf(database)('real Ops HTTP, BetterAuth credentials and PostgreSQL authorization; no providers', () => {
  const pool = database?.pool!;
  let app: NestFastifyApplication, agent: Awaited<ReturnType<typeof composeAgentRuntime>>;
  let adminCookie: string, viewerCookie: string, adminId: string;
  const step = vi.fn<StepModel['step']>(async (_input, _signal, delta) => {
    await delta('Hola.'); return { usage: { inputTokens: 4, outputTokens: 2 }, toolCalls: [], firstOutputMs: 2 };
  });
  const configuration = async (cookie = adminCookie) => (await app.inject({ url: '/api/ops/configuration', headers: { cookie } })).json();
  const write = (cookie: string, body: unknown, route = '/api/ops/configuration', source = origin, method: 'PUT' | 'POST' = 'PUT') =>
    app.inject({ method, url: route, headers: { cookie, origin: source }, payload: body });
  beforeAll(async () => {
    await database!.migrate();
    agent = await composeAgentRuntime(pool, env);
    agent.probe = new AgentModelProbe(pool, agent.runtime, { create: () => ({ provider: 'fake', model: 'fake', step }) }, agent.attempts);
    // No lifecycle worker is registered: this HTTP suite cannot awaken an older queued job.
    for (const role of ['admin', 'viewer'] as const) {
      const created = await provisionOpsOperator(pool, { email: `http-ops-${role}@agent.invalid`, password, name: 'Operador de prueba', role });
      if (role === 'admin') adminId = created.user_id;
    }
    const auth = createAuth(env, database!.db, createOtpDelivery(env));
    class OpsTestModule {}
    Module({ controllers: [AgentOpsController], providers: [SessionGuard, OpsSessionGuard,
      { provide: AUTH, useValue: auth }, { provide: AGENT_COMPONENTS, useValue: agent }] })(OpsTestModule);
    app = await NestFactory.create<NestFastifyApplication>(OpsTestModule, new FastifyAdapter(), { logger: false });
    app.setGlobalPrefix('api');
    registerAuthHttp(app.getHttpAdapter().getInstance(), auth, env.BETTER_AUTH_URL);
    await app.init(); await app.getHttpAdapter().getInstance().ready();
    for (const role of ['admin', 'viewer'] as const) {
      const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin },
        payload: { email: `http-ops-${role}@agent.invalid`, password, rememberMe: true } });
      expect(response.statusCode).toBe(200);
      const cookie = response.cookies.map(cookie => `${cookie.name}=${cookie.value}`).join('; ');
      if (role === 'admin') adminCookie = cookie; else viewerCookie = cookie;
    }
  });
  afterAll(async () => { await app?.close(); await agent?.engine.close(); await agent?.runner.close(); await pool.end(); });

  it('allows signed-in operators only and keeps email signup disabled', async () => {
    const denied = await app.inject({ url: '/api/ops/me' });
    expect(denied.statusCode).toBe(401); expect(denied.headers['cache-control']).toContain('no-store');
    expect((await app.inject({ url: '/api/ops/me', headers: { cookie: adminCookie } })).json()).toMatchObject({ role: 'admin' });
    expect((await app.inject({ url: '/api/ops/me', headers: { cookie: viewerCookie } })).json()).toMatchObject({ role: 'viewer' });
    const signup = await app.inject({ method: 'POST', url: '/api/auth/sign-up/email', headers: { origin },
      payload: { email: 'public-signup@agent.invalid', password, name: 'No debe crearse' } });
    expect(signup.statusCode).not.toBe(200);
    expect((await pool.query('SELECT 1 FROM public."user" WHERE email=$1', ['public-signup@agent.invalid'])).rowCount).toBe(0);
  });
  it('enforces viewer, Origin and digest checks before configuration changes or a paid probe', async () => {
    const current = await configuration(), body = { configuration: current.configuration, expected_digest: current.digest, reason: 'Prueba HTTP' };
    expect((await write(viewerCookie, body)).statusCode).toBe(403);
    expect((await write(adminCookie, body, undefined, 'https://foreign.invalid')).statusCode).toBe(403);
    const probe = { expected_digest: current.digest, model_id: current.configuration.conversation.model_id, reasoning: 'auto', text: 'Hola' };
    expect((await write(viewerCookie, probe, '/api/ops/models/probe', origin, 'POST')).statusCode).toBe(403);
    expect(step).not.toHaveBeenCalled();
    const updated = structuredClone(current.configuration); updated.editorial.instructions += '\nHabla con claridad.';
    const saved = await write(adminCookie, { ...body, configuration: updated }); expect(saved.statusCode).toBe(200);
    const stale = await write(adminCookie, body); expect(stale.statusCode).toBe(409);
    expect(stale.json().current.digest).toBe(saved.json().digest);
  });
  it('admits a deliberate probe once and reports unknown price without pretending zero cost', async () => {
    const current = await configuration();
    const response = await write(adminCookie, { expected_digest: current.digest, model_id: current.configuration.conversation.model_id,
      reasoning: 'auto', text: 'Hola' }, '/api/ops/models/probe', origin, 'POST');
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ ok: true, text: 'Hola.', amount: null, attempt_id: expect.any(String) });
    expect(step).toHaveBeenCalledTimes(1);
    const costs = (await app.inject({ url: `/api/ops/contacts/${adminId}/costs`, headers: { cookie: adminCookie } })).json();
    expect(costs.unknown_attempts).toBeGreaterThanOrEqual(1); expect(costs.total_amount).toBeNull();
  });
  it('keeps captured provider content separate, redacts credentials and expires captured bodies honestly', async () => {
    const session = (await pool.query('SELECT id FROM public.session WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [adminId])).rows[0];
    const identity = { userId: adminId, sessionId: session.id as string };
    const turn = await agent.conversations.begin(identity, { clientTurnId: randomUUID(), surface: 'app', text: 'Prueba de observación' });
    const trace = new AgentTrace(pool, identity, turn);
    trace.record('provider.request', { authorization: 'synthetic-secret-not-for-trace', input: 'contenido de prueba' }); await trace.flush();
    const detail = await app.inject({ url: `/api/ops/contacts/${adminId}/turns/${turn.id}`, headers: { cookie: adminCookie } });
    expect(detail.statusCode).toBe(200); const event = detail.json().trace[0];
    const full = await app.inject({ url: `/api/ops/contacts/${adminId}/trace/${event.id}`, headers: { cookie: adminCookie } });
    expect(full.body).not.toContain('synthetic-secret-not-for-trace'); expect(full.json().payload_state).toBe('recorded');
    await pool.query("UPDATE agent_runtime.trace_payloads SET expires_at=clock_timestamp()-interval '1 second' WHERE event_id=$1", [event.id]);
    await agent.jobs.sweep(); await agent.jobs.maintenance();
    const expired = await app.inject({ url: `/api/ops/contacts/${adminId}/trace/${event.id}`, headers: { cookie: adminCookie } });
    expect(expired.json()).toMatchObject({ payload_state: 'expired', payload: null });
    expect((await pool.query('SELECT payload FROM agent_runtime.trace_payloads WHERE event_id=$1', [event.id])).rows[0].payload).toEqual({ expired: true });
  });
});
