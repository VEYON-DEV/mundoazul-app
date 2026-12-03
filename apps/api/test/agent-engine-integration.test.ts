import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentEvent, AgentTurnRequest } from '@mundoazul/shared';
import { loadEnv } from '../src/env.js';
import { AgentConversationEngine } from '../src/agent-runtime/engine/conversation-engine.js';
import { StepFailure, ToolImageResult, type StepModel } from '../src/agent-runtime/engine/model.js';
import { CAMERA_ALREADY_LOOKED, CAMERA_FRAME_MISSING, CAMERA_HISTORY, CAMERA_UNAVAILABLE } from '../src/agent-runtime/engine/camera-tool.js';
import { cameraFrame, jpeg } from './fixtures/camera-frame.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { AgentActivityStore } from '../src/agent-runtime/postgres/activity.js';
import { AgentAttemptStore } from '../src/agent-runtime/postgres/attempts.js';
import { AgentMemoryStore } from '../src/agent-runtime/postgres/memory.js';
import { AgentJobStore } from '../src/agent-runtime/postgres/jobs.js';
import { runtimeCredentials, runtimeDefaults, INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const person = { userId: 'engine-person', sessionId: 'engine-session' };
const request = (text = 'Hola'): AgentTurnRequest => ({ clientTurnId: randomUUID(), text, surface: 'app' });
const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_URL: 'http://localhost:3100',
  BETTER_AUTH_SECRET: 'x'.repeat(32), ANTHROPIC_API_KEY: 'synthetic-unused' });
const collect = async (events: AsyncIterable<AgentEvent>) => { const result: AgentEvent[] = []; for await (const event of events) result.push(event); return result; };

describe.runIf(database)('agent engine composition with real PostgreSQL and an unpaid fake model', () => {
  const pool = database?.pool!;
  let engine: AgentConversationEngine;
  const conversations = new AgentConversationStore(pool);
  const runtime = new AgentRuntimeStore(pool, runtimeCredentials(env), INSTALLED_AGENT_TOOLS);
  const activity = new AgentActivityStore(pool), attempts = new AgentAttemptStore(pool);
  const memory = new AgentMemoryStore(pool), jobs = new AgentJobStore(pool);
  const wake = vi.fn(), errors = vi.fn();
  const run = (step: StepModel['step'], toolResultImages = false) => {
    engine = new AgentConversationEngine({ pool, conversations, runtime, activity, attempts, memory, jobs,
      runner: { wake, cancel: vi.fn() }, models: { create: () => ({ provider: 'fake', model: 'fake', step, maxOutputTokens: 1024,
        contextWindowTokens: 147456, maxContextTokens: 147456, images: toolResultImages, toolResultImages }) } }, async () => 'Sin pendientes.', errors);
    return engine;
  };
  beforeAll(async () => {
    await database!.migrate(); await runtime.seed(runtimeDefaults(env));
    await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING', [person.userId, 'engine@agent.invalid']);
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE agent_runtime.conversations CASCADE');
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [person.sessionId, person.userId]);
    errors.mockClear(); wake.mockClear();
  });
  afterAll(async () => { await engine?.close(); await pool.end(); });

  it('persiste solo las notas de cámara y admite el mismo turno sin la foto', async () => {
    const step = vi.fn<StepModel['step']>(async (input, _signal, delta) => {
      const ordinal = step.mock.calls.length;
      if (ordinal < 3) {
        expect(input.tools.some(tool => tool.name === 'mirar_camara')).toBe(true);
        return { usage: {}, toolCalls: [{ name: 'mirar_camara', id: `look-${ordinal}`, input: {} }] };
      }
      await delta('Ya vi.'); return { usage: {}, toolCalls: [] };
    });
    run(step, true);
    const signal = new AbortController().signal;
    const textTurn = { ...request('¿Qué ves?'), screen: '/camara' };
    const events = await collect(engine.stream(person, { ...textTurn, cameraFrame, clientCapabilities: { camera: 1 } }, signal));
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect(step.mock.calls[0]?.[0].exchanges).toEqual([]);
    expect(step.mock.calls[1]?.[0].exchanges[0]?.result).toBeInstanceOf(ToolImageResult);
    expect(step.mock.calls[2]?.[0].exchanges.map(exchange => exchange.result))
      .toEqual([step.mock.calls[1]?.[0].exchanges[0]?.result, expect.objectContaining({ text: CAMERA_ALREADY_LOOKED })]);
    const turnId = (events[0] as Extract<AgentEvent, { type: 'turn' }>).turnId;
    const results = (await pool.query(`SELECT r.result FROM agent_runtime.tool_results r
      JOIN agent_runtime.tool_calls c ON r.activity_id=c.id WHERE c.turn_id=$1 ORDER BY c.step`, [turnId])).rows;
    expect(results).toEqual([{ result: CAMERA_HISTORY }, { result: CAMERA_ALREADY_LOOKED }]);
    const inclusion = (await pool.query(`SELECT i.model_result FROM agent_runtime.tool_inclusions i
      JOIN agent_runtime.model_inputs m ON m.id=i.input_id WHERE m.turn_id=$1`, [turnId])).rows;
    expect(inclusion).toHaveLength(3);
    expect(inclusion.map(row => row.model_result)).toEqual(expect.arrayContaining([
      'Foto JPEG: 64 × 64 píxeles.', 'Foto JPEG: 64 × 64 píxeles.', null,
    ]));
    const traces = (await pool.query(`SELECT kind,payload FROM agent_runtime.trace_events e
      JOIN agent_runtime.trace_payloads p ON p.event_id=e.id WHERE e.turn_id=$1 ORDER BY elapsed_ms`, [turnId])).rows;
    expect(traces.map(row => row.kind)).toEqual(expect.arrayContaining(['camera.frame_attached', 'camera.looked']));
    expect(JSON.stringify([events, traces, results, inclusion])).not.toContain(jpeg);
    expect((await collect(engine.stream(person, textTurn, signal)))[0]).toMatchObject({ type: 'turn', created: false });
    expect(step).toHaveBeenCalledTimes(3);
    await conversations.recordPlayback(person, turnId, { heardMs: 1000, interrupted: false });
    await collect(engine.stream(person, { ...request('Gracias'), screen: '/camara' }, signal));
    const next = step.mock.calls[3]![0];
    expect(next.history?.flatMap(group => group.exchanges.map(exchange => exchange.result))).toContain(CAMERA_HISTORY);
    expect(next.tools.some(tool => tool.name === 'mirar_camara')).toBe(false);
    expect(next.context).toContain(CAMERA_FRAME_MISSING);
    expect(next.messages.every(message => !message.image)).toBe(true);
    expect(JSON.stringify(next)).not.toContain(jpeg);
  });

  it('agrega el aviso al contexto si el modelo no admite la foto en la herramienta', async () => {
    const step = vi.fn<StepModel['step']>(async (_input, _signal, delta) => {
      await delta('Ahora no puedo ver por la cámara.'); return { usage: {}, toolCalls: [] };
    });
    run(step);
    await collect(engine.stream(person, { ...request(), screen: '/camara', cameraFrame, clientCapabilities: { camera: 1 } },
      new AbortController().signal));
    const input = step.mock.calls[0]![0];
    expect(input.tools.some(tool => tool.name === 'mirar_camara')).toBe(false);
    expect(input.context).toContain(CAMERA_UNAVAILABLE);
    expect(input.instructions).not.toContain(CAMERA_UNAVAILABLE);
    expect(input.messages.every(message => !message.image)).toBe(true);
  });

  it('retains old-APK proposals as offered with playback unconfirmed, without relabeling them on the next turn', async () => {
    const step = vi.fn<StepModel['step']>(async (input, _signal, delta) => {
      await delta('Vamos a tu ritmo.'); return { usage: { inputTokens: 5, outputTokens: 4 }, toolCalls: [] };
    });
    run(step);
    const received = [];
    for await (const event of engine.streamLegacy(person, { text: 'Hola', history: [] }, new AbortController().signal)) received.push(event);
    expect(received.some(event => event.type === 'text')).toBe(true);
    const previous = (await pool.query('SELECT id,status,playback_status,heard_ms FROM agent_runtime.turns WHERE user_id=$1', [person.userId])).rows[0];
    expect(previous).toMatchObject({ status: 'completed', playback_status: 'legacy_unconfirmed', heard_ms: null });
    const context = await conversations.context(person);
    expect(context.messages.find(message => message.role === 'assistant')?.content).toBe('Vamos a tu ritmo.');
    await collect(engine.stream(person, request('Otra pregunta'), new AbortController().signal));
    expect((await pool.query('SELECT status FROM agent_runtime.turns WHERE id=$1', [previous.id])).rows[0].status).toBe('completed');
  });

  it('refuses new TTS for a superseded or expired pinned turn', async () => {
    run(async (_input, _signal, delta) => { await delta('Una respuesta.'); return { usage: {}, toolCalls: [] }; });
    const received = await collect(engine.stream(person, request(), new AbortController().signal));
    const turnId = (received[0] as Extract<AgentEvent, { type: 'turn' }>).turnId;
    expect((await runtime.readPinned(person, turnId)).digest).toMatch(/^[a-f0-9]{64}$/);
    await pool.query("UPDATE agent_runtime.audio_leases SET expires_at=clock_timestamp()-interval '1 second' WHERE user_id=$1", [person.userId]);
    await expect(runtime.readPinned(person, turnId)).rejects.toMatchObject({ code: 'not_found' });
    await conversations.begin(person, request('Otra pregunta'));
    await expect(runtime.readPinned(person, turnId)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('pins configuration, persists generated output, and never reruns an idempotent request', async () => {
    const step = vi.fn<StepModel['step']>(async (_input, _signal, delta) => {
      await delta('Aquí estoy.'); return { usage: { inputTokens: 20, outputTokens: 4 }, toolCalls: [] };
    });
    run(step); const input = request();
    const events = await collect(engine.stream(person, input, new AbortController().signal));
    const metadata = events[0]; expect(metadata).toMatchObject({ type: 'turn', created: true });
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect((await pool.query('SELECT status,playback_status,heard_ms,runtime_digest FROM agent_runtime.turns WHERE user_id=$1', [person.userId])).rows[0])
      .toMatchObject({ status: 'completed', playback_status: 'pending', heard_ms: null, runtime_digest: metadata.type === 'turn' ? metadata.runtimeDigest : undefined });
    expect((await pool.query('SELECT status,usage,amount FROM agent_runtime.provider_attempts WHERE user_id=$1', [person.userId])).rows)
      .toEqual([expect.objectContaining({ status: 'completed', amount: null, usage: { inputTokens: 20, outputTokens: 4 } })]);
    const replay = await collect(engine.stream(person, input, new AbortController().signal));
    expect(replay[0]).toMatchObject({ type: 'turn', created: false, status: 'completed' });
    expect(replay.some(event => event.type === 'text')).toBe(false);
    expect(step).toHaveBeenCalledTimes(1);
    expect((await conversations.context(person)).messages.some(message => message.role === 'assistant')).toBe(false);
    expect(errors).not.toHaveBeenCalled(); await engine.close();
  });

  it('interrupts output, settles its partial text and keeps only the confirmed spoken prefix in context', async () => {
    run(async (_input, signal, delta) => {
      await delta('Hola. Podemos continuar.');
      await new Promise<void>((_resolve, reject) => { signal.addEventListener('abort', () => reject(new StepFailure('cancelled')), { once: true }); });
      return { usage: {}, toolCalls: [] };
    });
    const stream = engine.stream(person, request(), new AbortController().signal);
    const first = (await stream.next()).value!; expect(first.type).toBe('turn');
    const text = (await stream.next()).value!; expect(text.type).toBe('text');
    if (first.type !== 'turn') throw new Error('missing metadata');
    await engine.interrupt(person, first.turnId, { heardMs: 700, interrupted: true, completedText: 'Hola.' });
    await expect(stream.next()).rejects.toMatchObject({ code: 'cancelled' });
    const row = (await pool.query('SELECT * FROM agent_runtime.turns WHERE id=$1', [first.turnId])).rows[0];
    expect(row).toMatchObject({ status: 'superseded', playback_status: 'interrupted', completed_text: 'Hola.', heard_ms: 700 });
    expect((await pool.query("SELECT content,is_partial FROM agent_runtime.messages WHERE turn_id=$1 AND role='assistant'", [first.turnId])).rows[0])
      .toEqual({ content: 'Hola. Podemos continuar.', is_partial: true });
    const context = await conversations.context(person);
    expect(context.messages.find(message => message.role === 'assistant')?.content).not.toContain('Podemos continuar');
    await engine.close();
  });

  it('does not abort the active response when an older idempotent request is replayed or changed', async () => {
    let activeSignal: AbortSignal | undefined;
    const step = vi.fn<StepModel['step']>(async (_input, signal, delta) => {
      if (step.mock.calls.length === 1) { await delta('Primera respuesta.'); return { usage: {}, toolCalls: [] }; }
      activeSignal = signal; await delta('Segunda respuesta.');
      await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(new StepFailure('cancelled')), { once: true }));
      return { usage: {}, toolCalls: [] };
    });
    run(step); const first = request('Primera pregunta');
    await collect(engine.stream(person, first, new AbortController().signal));
    const second = engine.stream(person, request('Segunda pregunta'), new AbortController().signal);
    const metadata = (await second.next()).value!; expect((await second.next()).value?.type).toBe('text');
    const replay = await collect(engine.stream(person, first, new AbortController().signal));
    expect(replay[0]).toMatchObject({ type: 'turn', created: false });
    await expect(collect(engine.stream(person, { ...first, text: 'Otro cuerpo' }, new AbortController().signal))).rejects.toMatchObject({ code: 'conflict' });
    expect(activeSignal?.aborted).toBe(false); expect(step).toHaveBeenCalledTimes(2);
    if (metadata.type !== 'turn') throw new Error('missing metadata');
    expect((await pool.query('SELECT status FROM agent_runtime.turns WHERE id=$1', [metadata.turnId])).rows[0].status).toBe('active');
    await engine.interrupt(person, metadata.turnId); await expect(second.next()).rejects.toMatchObject({ code: 'cancelled' });
    await engine.close();
  });

  it('tells the model where the person is without storing the screen as speech or history, and journals a tool before the next model input', async () => {
    const step = vi.fn<StepModel['step']>(async (input, _signal, delta) => {
      if (!input.exchanges.length) return { usage: { inputTokens: 5 }, toolCalls: [{ id: 'recall-1', name: 'recordar', input: { query: 'caminar' } }] };
      await delta('Podemos conversar.'); return { usage: { outputTokens: 3 }, toolCalls: [] };
    });
    run(step);
    await collect(engine.stream(person, { ...request(), screen: '/mundo' }, new AbortController().signal));
    const raw = (await pool.query("SELECT content FROM agent_runtime.messages WHERE user_id=$1 AND role='user'", [person.userId])).rows;
    expect(raw).toEqual([{ content: 'Hola' }]);
    expect((await pool.query('SELECT * FROM agent_runtime.context_events WHERE user_id=$1', [person.userId])).rowCount).toBe(0);
    expect(step.mock.calls[0]![0].context).toContain('Dónde está: en la app, en Mis mundos, el mapa de las islas.');
    expect(step.mock.calls[0]![0].instructions).not.toMatch(/Dónde está|Ahora:/);
    expect((await pool.query('SELECT c.status,r.result FROM agent_runtime.tool_calls c JOIN agent_runtime.tool_results r ON r.activity_id=c.id WHERE c.user_id=$1', [person.userId])).rows[0])
      .toMatchObject({ status: 'completed', result: 'No encontré una cita guardada sobre eso.' });
    expect((await pool.query('SELECT * FROM agent_runtime.tool_inclusions WHERE user_id=$1', [person.userId])).rowCount).toBe(1);
    // La pantalla ya no es un aviso guardado: ningún aviso entró al modelo.
    expect((await pool.query('SELECT * FROM agent_runtime.model_events WHERE user_id=$1', [person.userId])).rowCount).toBe(0);
    expect(step).toHaveBeenCalledTimes(2); expect(errors).not.toHaveBeenCalled(); await engine.close();
  });

  it.each(['internal','companion'] as const)('retains movement safety in app after an %s turn without exposing app guides in that mode',async(mode)=>{
    let phase:'prepare'|'open'|'internal'|'companion'|'verify'='prepare';
    const calls:Record<string,number>={};
    run(async(input,_signal,delta)=>{
      calls[phase]=(calls[phase]??0)+1;
      if(phase==='verify')expect(input.context).toContain('Ante dolor en el pecho, mareo o falta de aire');
      if(phase==='internal'||phase==='companion')expect(`${input.instructions}\n${input.context ?? ''}`).not.toContain('# Compañero del Valle del Movimiento');
      if(!input.exchanges.length&&phase==='prepare')return {usage:{},toolCalls:[{id:'prepare',name:'preparar_trabajo',input:{tema:'Cómo cuidar una planta',titulo:'Las plantas'}}]};
      if(!input.exchanges.length&&phase==='open')return {usage:{},toolCalls:[{id:'routine',name:'activity_open',input:{activityId:'rutina'}}]};
      if(!input.exchanges.length&&phase==='companion')return {usage:{},toolCalls:[{id:'phone',name:'phone_guide',input:{task:'message'}}]};
      if(phase!=='internal')await delta('Aquí estoy.');return {usage:{},toolCalls:[]};
    });
    const prepare=await collect(engine.stream(person,request('Explica cómo cuidar una planta'),new AbortController().signal));
    await conversations.recordPlayback(person,(prepare[0] as Extract<AgentEvent,{type:'turn'}>).turnId,{heardMs:1000,interrupted:false});
    phase='open';const opened=await collect(engine.stream(person,request('Abre la rutina'),new AbortController().signal));
    await conversations.recordPlayback(person,(opened[0] as Extract<AgentEvent,{type:'turn'}>).turnId,{heardMs:1000,interrupted:false});
    if(mode==='internal'){
      const claim=await jobs.claim(randomUUID());expect(claim?.kind).toBe('assistant.prepare');await jobs.complete(claim!,{result:'Una planta necesita cuidados.'});
      phase='internal';await collect(engine.reenter(person,new AbortController().signal));
    }else{
      phase='companion';await collect(engine.stream(person,{...request('Cómo escribo un mensaje'),surface:'companion'},new AbortController().signal));
    }
    phase='verify';await collect(engine.stream(person,request('Me mareo'),new AbortController().signal));
    expect(calls[mode]).toBeGreaterThanOrEqual(1);expect(calls.verify).toBeGreaterThanOrEqual(1);await engine.close();
  });

  it('refuses a revoked authentication session before a provider attempt', async () => {
    const step = vi.fn<StepModel['step']>(); run(step);
    await pool.query("UPDATE public.session SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1", [person.sessionId]);
    await expect(collect(engine.stream(person, request(), new AbortController().signal))).rejects.toMatchObject({ code: 'lease_lost' });
    expect(step).not.toHaveBeenCalled(); await engine.close();
  });

  it('reenters through the same engine as a server event, can stay silent, and never interrupts user speech', async () => {
    const origin = await conversations.begin(person, request('Prepara algo'));
    const pinned = await runtime.readForTurn(person);
    await jobs.enqueue(person, origin, pinned, 'explanation-1', 'El agua', 'Explica el ciclo del agua');
    const claim = await jobs.claim(randomUUID());
    expect(claim?.kind).toBe('assistant.prepare');
    await jobs.complete(claim!, { result: 'El agua circula entre el cielo y la tierra.' });
    const step = vi.fn<StepModel['step']>(async () => ({ usage: { inputTokens: 10 }, toolCalls: [] }));
    run(step);
    await expect(collect(engine.reenter(person, new AbortController().signal))).rejects.toMatchObject({ code: 'lease_busy' });
    expect(step).not.toHaveBeenCalled();
    await conversations.finish(person, origin, 'completed');
    await conversations.recordPlayback(person, origin.id, { heardMs: 0, interrupted: false });
    const events = await collect(engine.reenter(person, new AbortController().signal));
    expect(events[0]).toMatchObject({ type: 'turn', created: true, deliveryReceiptId: expect.any(String) });
    expect(events.some(event => event.type === 'text')).toBe(false);
    expect(step).toHaveBeenCalledTimes(1);
    expect((await pool.query("SELECT content FROM agent_runtime.messages WHERE user_id=$1 AND role='user'", [person.userId])).rows)
      .toEqual([{ content: 'Prepara algo' }]);
    expect((await pool.query("SELECT * FROM agent_runtime.job_deliveries WHERE user_id=$1 AND channel='avatar_speech'", [person.userId])).rows[0])
      .toMatchObject({ status: 'completed', heard_ms: 0, reentry_turn_id: expect.any(String) });
    expect(step.mock.calls[0]![0].context).toContain('no un mensaje nuevo de la persona');
    expect(errors).not.toHaveBeenCalled(); await engine.close();
  });
});
