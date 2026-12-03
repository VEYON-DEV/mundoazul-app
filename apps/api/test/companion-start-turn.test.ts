import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { agentTurnRequestSchema, type AgentEvent, type ScreenObservation } from '@mundoazul/shared';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { COMPANION_START_TURN, companionStartNote, currentCompanionStartNote } from '../src/agent-runtime/conversation/companion-start.js';
import { validateBegin } from '../src/agent-runtime/conversation/validation.js';
import { answeredOnScreen, projectMessages, turnClock } from '../src/agent-runtime/engine/time-context.js';
import { AgentConversationEngine } from '../src/agent-runtime/engine/conversation-engine.js';
import type { StepModel } from '../src/agent-runtime/engine/model.js';
import { AgentActivityStore } from '../src/agent-runtime/postgres/activity.js';
import { AgentAttemptStore } from '../src/agent-runtime/postgres/attempts.js';
import { AgentJobStore } from '../src/agent-runtime/postgres/jobs.js';
import { AgentMemoryStore } from '../src/agent-runtime/postgres/memory.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { runtimeCredentials, runtimeDefaults, INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { loadEnv } from '../src/env.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const carla = { userId: 'companion-carla', sessionId: 'session-carla' };
const start = () => ({ clientTurnId: randomUUID(), text: '', surface: 'companion' as const, screen: 'companion:screen',
  trigger: 'companion_start' as const, companionGoal: 'YouTube: buscar recetas' });

describe('turno que inicia la app al salir de MundoAzul con una meta', () => {
  it('solo existe acompañando, con meta y sin texto; nunca se confunde con habla', () => {
    const ok = { ...start(), clientTurnId: randomUUID() };
    expect(agentTurnRequestSchema.safeParse(ok).success).toBe(true);
    expect(agentTurnRequestSchema.safeParse({ ...ok, text: 'Hola' }).success).toBe(false);
    expect(agentTurnRequestSchema.safeParse({ ...ok, surface: 'app' }).success).toBe(false);
    expect(agentTurnRequestSchema.safeParse({ ...ok, companionGoal: undefined }).success).toBe(false);
    expect(agentTurnRequestSchema.safeParse({ ...ok, trigger: undefined }).success).toBe(false);
    expect(() => validateBegin(ok)).not.toThrow();
    expect(() => validateBegin({ ...ok, companionGoal: undefined })).toThrow();
    expect(() => validateBegin({ ...ok, text: 'dijo algo' })).toThrow();
    expect(() => validateBegin({ ...ok, trigger: undefined })).toThrow();
    expect(companionStartNote('YouTube «x»‮')).toContain('«YouTube x».');
    expect(companionStartNote('YouTube')).toContain('nadie le habló');
    // Queda en el historial sin el saludo (turno con pantalla): solo el hecho, sin la orden de saludar y dar el primer paso.
    expect(companionStartNote('YouTube')).not.toContain('primer paso');
    // Un aviso guardado con la redacción anterior se lee con la actual: la orden deja de estar en el historial.
    const old = 'salió de MundoAzul y tu personaje ya flota sobre su celular para guiarla en «WhatsApp: escribir al grupo Familia». En ese momento nadie le habló: si aún no la saludaste, saluda en una frase corta y dale solo el primer paso (si para eso hace falta abrir otra app y puedes, ábrela); luego espera a que te hable.';
    expect(currentCompanionStartNote(old)).toBe(companionStartNote('WhatsApp: escribir al grupo Familia'));
    expect(currentCompanionStartNote('sin meta')).not.toContain('primer paso');
  });
});

describe.runIf(database)('turno de inicio de Acompañarme en PostgreSQL', () => {
  const pool = database?.pool!;
  const store = new AgentConversationStore(pool);
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_URL: 'http://localhost:3100', BETTER_AUTH_SECRET: 'x'.repeat(32), ANTHROPIC_API_KEY: 'synthetic-unused' });
  const runtime = new AgentRuntimeStore(pool, runtimeCredentials(env), INSTALLED_AGENT_TOOLS);
  let engine: AgentConversationEngine | undefined;
  beforeAll(async () => {
    await database!.migrate();
    await runtime.seed(runtimeDefaults(env));
    await pool.query(`INSERT INTO public."user"(id,name,email) VALUES('companion-carla','Carla','carla@agent.invalid') ON CONFLICT DO NOTHING`);
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [carla.sessionId, carla.userId]);
  });
  beforeEach(async () => { await pool.query('TRUNCATE agent_runtime.conversations CASCADE'); });
  afterAll(async () => { await engine?.close(); await pool.end(); });

  it('lo guarda como contexto de la app, no como palabras de la persona, y el modelo tiene a qué responder', async () => {
    const turn = await store.begin(carla, { ...start(), ephemeralScreen: true });
    expect(turn.created).toBe(true);
    expect((await pool.query("SELECT 1 FROM agent_runtime.messages WHERE role='user'")).rowCount).toBe(0);
    const context = await store.context(carla);
    const last = context.messages.at(-1)!;
    expect(last).toMatchObject({ role: 'user', provenance: 'app_activity' });
    expect(last.content).toContain('Contexto de la app, no palabras de la persona');
    expect(last.content).toContain('«YouTube: buscar recetas»');
    // Lo que diga después la persona sí es habla, y queda después del aviso.
    const spoken = await store.begin(carla, { clientTurnId: randomUUID(), text: '¿Dónde busco?', surface: 'companion' });
    expect(spoken.created).toBe(true);
    const after = await store.context(carla);
    expect(after.messages.map(message => message.provenance)).toEqual(['app_activity', 'user_speech']);
  });

  it('lo que dijo en un turno con pantalla ya respondido llega marcado, sin la respuesta; uno reemplazado, no', async () => {
    const root = await store.open(carla);
    const old = 'salió de MundoAzul y tu personaje ya flota sobre su celular para guiarla en «WhatsApp: escribir al grupo Familia». En ese momento nadie le habló: si aún no la saludaste, saluda en una frase corta y dale solo el primer paso; luego espera a que te hable.';
    await pool.query(`INSERT INTO agent_runtime.context_events(user_id,conversation_id,context_epoch,source_key,provenance,content)
      VALUES($1,$2,$3,$4,'app_activity',$5)`, [carla.userId, root.id, root.contextEpoch, `companion-start:${randomUUID()}`, old]);
    const said = (text: string, extra = {}) => store.begin(carla, { clientTurnId: randomUUID(), text, surface: 'companion', screen: 'companion:screen', ephemeralScreen: true, ...extra });
    const opened = await store.begin(carla, { ...start(), ephemeralScreen: true });
    await store.finish(carla, opened, 'completed');
    await store.recordPlayback(carla, opened.id, { heardMs: null, interrupted: false });
    const asked = await said('¿cómo hago pa escribirle a la familia?');
    await store.finish(carla, asked, 'completed');
    await store.recordPlayback(carla, asked.id, { heardMs: 2400, interrupted: false });
    const cut = await said('hola, si me escuchas di 1 2 3');
    await said('¿me escuchas?', { interruptedTurnId: cut.id });
    const context = await store.context(carla);
    // El aviso viejo sin turno propio (guardado antes) no consta como respondido; el del inicio con pantalla, sí.
    expect(context.messages.map(m => [m.provenance, m.answeredOnScreen ?? false])).toEqual([
      ['app_activity', false], ['app_activity', opened.id], ['user_speech', asked.id], ['user_speech', false], ['user_speech', false]]);
    expect(context.messages[0]!.content).toContain(companionStartNote('WhatsApp: escribir al grupo Familia'));
    expect(context.messages[0]!.content).not.toContain('primer paso');
    const model = projectMessages(context.messages, turnClock(undefined, 'America/Lima')).map(m => m.content);
    expect(model[2]).toContain(answeredOnScreen('¿cómo hago pa escribirle a la familia?'));
    expect(model[3]).not.toContain('Ya le respondiste');
    expect(model.every(m => typeof m === 'string')).toBe(true);
    expect(context.messages.some(m => m.role === 'assistant')).toBe(false);
  });

  it('mira la pantalla de ese momento, abre la app de la meta y da el primer paso sin guardar la imagen', async () => {
    const seen: ScreenObservation = { id: randomUUID(), revision: 1, packageName: 'com.sec.android.app.launcher', windowId: 3, displayId: 0,
      window: { left: 0, top: 0, right: 1080, bottom: 2400 }, geometry: { widthPx: 1080, heightPx: 2400, rotation: 0, densityDpi: 420, bars: [], keyboard: null, cutout: [] },
      capturedAt: new Date().toISOString(), validForMs: 30000, nodes: [],
      image: { mediaType: 'image/jpeg', width: 108, height: 240, data: readFileSync(new URL('./fixtures/screen-vision.jpg', import.meta.url)).toString('base64') } };
    const first = 'Ya abrí YouTube. Toca la lupa de arriba para buscar recetas.';
    const step: StepModel['step'] = async (input, _signal, delta) => {
      expect(input.tools.map(t => t.name).sort()).toEqual(['abrir_app', 'screen_point']);
      const current = [...input.messages].reverse().find(m => m.role === 'user');
      expect(current?.content).toContain('Contexto de la app, no palabras de la persona');
      expect(input.context).toContain(COMPANION_START_TURN);
      expect(current?.image?.data()).toEqual(Buffer.from(seen.image!.data, 'base64'));
      if (!input.exchanges.length) return { usage: {}, toolCalls: [{ id: 'open-yt', name: 'abrir_app', input: { app: 'YouTube' } }] };
      expect(input.exchanges[0]!.result).toContain('Abrí «YouTube» y ya está en su pantalla');
      await delta(first); return { usage: {}, toolCalls: [] };
    };
    engine = new AgentConversationEngine({ pool, conversations: store, runtime, activity: new AgentActivityStore(pool), attempts: new AgentAttemptStore(pool),
      memory: new AgentMemoryStore(pool), jobs: new AgentJobStore(pool), runner: { wake: vi.fn(), cancel: vi.fn() },
      models: { create: () => ({ provider: 'fake', model: 'fake', images: true, step, maxOutputTokens: 1024, contextWindowTokens: 147456, maxContextTokens: 147456 }) } }, async () => '', vi.fn());
    const events: AgentEvent[] = [];
    for await (const event of engine.stream(carla, { ...start(), observation: seen, clientCapabilities: { screenHints: 1, appLaunch: 1 } }, new AbortController().signal)) {
      events.push(event);
      if (event.type === 'app_open') {
        expect(event).toMatchObject({ app: 'YouTube', store: false });
        await engine.appReceipt(carla, event.id, { status: 'opened', label: 'YouTube', visible: true });
      }
    }
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect(events.some(e => e.type === 'text' && e.delta === first)).toBe(true);
    for (const table of ['messages', 'tool_results', 'model_inputs', 'model_events', 'context_events', 'checkpoints']) {
      const rows = JSON.stringify((await pool.query(`SELECT * FROM agent_runtime.${table} WHERE user_id=$1`, [carla.userId])).rows);
      expect(rows, table).not.toContain(seen.image!.data); expect(rows, table).not.toContain(first);
    }
  });
});
