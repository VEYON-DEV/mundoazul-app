import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { agentTurnRequestSchema, SCREEN_UNAVAILABLE, type AgentEvent } from '@mundoazul/shared';
import { screenUnavailableNote, SCREEN_IMAGE_REJECTED } from '../src/agent-runtime/engine/screen-status.js';
import { AgentConversationEngine } from '../src/agent-runtime/engine/conversation-engine.js';
import type { StepModel } from '../src/agent-runtime/engine/model.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { AgentActivityStore } from '../src/agent-runtime/postgres/activity.js';
import { AgentAttemptStore } from '../src/agent-runtime/postgres/attempts.js';
import { AgentJobStore } from '../src/agent-runtime/postgres/jobs.js';
import { AgentMemoryStore } from '../src/agent-runtime/postgres/memory.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { runtimeCredentials, runtimeDefaults, INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { loadEnv } from '../src/env.js';
import { agentTestDatabase } from './agent-test-db.js';

const base = () => ({ clientTurnId: randomUUID(), text: '¿Puedes ver mi pantalla?', surface: 'companion' as const, screen: 'companion:screen' });

describe('acompañando sin imagen de su pantalla', () => {
  it('el celular dice por qué, solo acompañando y sin una imagen adjunta', () => {
    expect(agentTurnRequestSchema.safeParse({ ...base(), screenUnavailable: 'permission', screenDetail: 'screenshot_not_allowed' }).success).toBe(true);
    expect(agentTurnRequestSchema.safeParse({ ...base(), surface: 'app', screenUnavailable: 'off' }).success).toBe(false);
    expect(agentTurnRequestSchema.safeParse({ ...base(), screenDetail: 'changed' }).success).toBe(false);
    expect(agentTurnRequestSchema.safeParse({ ...base(), screenUnavailable: 'failed', screenDetail: 'Texto de la pantalla' }).success).toBe(false);
    expect(agentTurnRequestSchema.safeParse({ ...base(), screenUnavailable: 'nope' }).success).toBe(false);
  });
  it('a tu personaje le dice qué contestar, sin negar que alguna vez puede verla', () => {
    for (const reason of [...SCREEN_UNAVAILABLE, undefined]) {
      const note = screenUnavailableNote(reason);
      expect(note).toContain('no tienes imagen de su pantalla');
      expect(note).not.toMatch(/aunque/);
      if (reason !== 'magnified') expect(note).toContain('No digas que nunca puedes ver su pantalla');
    }
    expect(screenUnavailableNote('permission')).toContain('«Guía de MundoAzul»');
    expect(screenUnavailableNote('permission')).toContain('Que vea mi pantalla');
    expect(screenUnavailableNote('off')).toContain('Mi casa › Ayuda › Guía en la pantalla');
    expect(screenUnavailableNote('failed')).toContain('te vuelva a hablar');
    expect(SCREEN_IMAGE_REJECTED).toContain('No recibiste una imagen válida');
  });
});

const database = agentTestDatabase();
describe.runIf(database)('el turno sin imagen en PostgreSQL', () => {
  const pool = database?.pool!;
  const person = { userId: 'status-one', sessionId: 'status-session' };
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_URL: 'http://localhost:3100', BETTER_AUTH_SECRET: 'x'.repeat(32), ANTHROPIC_API_KEY: 'synthetic-unused' });
  const runtime = new AgentRuntimeStore(pool, runtimeCredentials(env), INSTALLED_AGENT_TOOLS);
  let engine: AgentConversationEngine | undefined;
  beforeAll(async () => {
    await database!.migrate(); await runtime.seed(runtimeDefaults(env));
    await pool.query(`INSERT INTO public."user"(id,name,email) VALUES($1,$1,'status@agent.invalid') ON CONFLICT DO NOTHING`, [person.userId]);
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE agent_runtime.conversations CASCADE');
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [person.sessionId, person.userId]);
  });
  afterAll(async () => { await engine?.close(); await pool.end(); });

  it.each([
    ['permission', 'screenshot_not_allowed', '«Guía de MundoAzul»'],
    [undefined, undefined, 'revise en Mi casa › Ayuda'],
  ] as const)('con motivo %s el contexto lo explica y la traza guarda solo el código', async (reason, detail, expected) => {
    const step: StepModel['step'] = async (input, _signal, delta) => {
      expect(input.context).toContain('En este turno no tienes imagen de su pantalla.');
      expect(input.context).toContain(expected);
      await delta('Para verla, activa la Guía de MundoAzul.'); return { usage: {}, toolCalls: [] };
    };
    engine = new AgentConversationEngine({ pool, conversations: new AgentConversationStore(pool), runtime, activity: new AgentActivityStore(pool),
      attempts: new AgentAttemptStore(pool), memory: new AgentMemoryStore(pool), jobs: new AgentJobStore(pool), runner: { wake: vi.fn(), cancel: vi.fn() },
      models: { create: () => ({ provider: 'fake', model: 'fake', images: true, step, maxOutputTokens: 1024, contextWindowTokens: 147456, maxContextTokens: 147456 }) } }, async () => '', vi.fn());
    const events: AgentEvent[] = [];
    for await (const event of engine.stream(person, { ...base(), ...(reason ? { screenUnavailable: reason } : {}), ...(detail ? { screenDetail: detail } : {}) },
      new AbortController().signal)) events.push(event);
    expect(events.at(-1)).toEqual({ type: 'done' });
    const kinds = (await pool.query(`SELECT kind FROM agent_runtime.trace_events WHERE user_id=$1 AND kind LIKE 'screen.%'`, [person.userId])).rows.map(r => r.kind);
    expect(kinds).toEqual([reason ? `screen.unavailable.${reason}.${detail}` : 'screen.unavailable.unreported']);
    await engine.close(); engine = undefined;
  });
});
