import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { inAgentTransaction } from '../src/agent-runtime/postgres/transaction.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const alice = { userId: 'agent-alice', sessionId: 'session-alice' };
const bob = { userId: 'agent-bob', sessionId: 'session-bob' };
const input = (text = 'Hola') => ({ clientTurnId: randomUUID(), text, surface: 'app' as const });

describe.runIf(database)('canonical agent conversation on PostgreSQL', () => {
  const pool = database?.pool!;
  const store = new AgentConversationStore(pool);
  beforeAll(async () => {
    await database!.migrate();
    await pool.query(`INSERT INTO public."user"(id,name,email) VALUES
      ('agent-alice','Alice','alice@agent.invalid'),('agent-bob','Bob','bob@agent.invalid') ON CONFLICT DO NOTHING`);
    for (const person of [alice, bob]) await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at)
      VALUES($1,$1,$2,clock_timestamp()+interval '1 hour') ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [person.sessionId, person.userId]);
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE agent_runtime.conversations CASCADE');
  });
  afterAll(async () => { await pool.end(); });

  it('retains one root across restarts and surfaces', async () => {
    const first = await store.open(alice);
    const again = await new AgentConversationStore(pool).open(alice);
    expect(again.id).toBe(first.id);
    const turn = await store.begin(alice, { ...input(), surface: 'companion' });
    expect(turn.conversationId).toBe(first.id);
    expect((await store.open(bob)).id).not.toBe(first.id);
  });

  it('admits a client turn only once and rejects changed intent', async () => {
    const request = input();
    const first = await store.begin(alice, request);
    const replay = await store.begin(alice, request);
    expect(first.created).toBe(true);
    expect(replay).toMatchObject({ id: first.id, created: false });
    await expect(store.begin(alice, { ...request, text: 'otra cosa' })).rejects.toMatchObject({ code: 'conflict' });
    expect((await pool.query('SELECT * FROM agent_runtime.messages')).rowCount).toBe(1);
  });

  it('supersedes atomically and keeps generated text separate from confirmed speech', async () => {
    const previous = await store.begin(alice, input());
    await store.writeAssistant(alice, previous, 'Hola. Seguimos caminando.', false);
    const next = await store.begin(alice, { ...input('Espera'), interruptedTurnId: previous.id,
      playback: { heardMs: 900, interrupted: true, completedText: 'Hola.' } });
    expect(next.interruptedTurnId).toBe(previous.id);
    await expect(store.fence(alice, previous)).rejects.toMatchObject({ code: 'lease_lost' });
    await store.finish(alice, previous, 'cancelled');
    const row = (await pool.query('SELECT * FROM agent_runtime.turns WHERE id=$1', [previous.id])).rows[0];
    expect(row).toMatchObject({ status: 'superseded', heard_ms: 900, completed_text: 'Hola.', playback_status: 'interrupted' });
    const context = await store.context(alice);
    expect(context.messages.find(message => message.role === 'assistant')?.content).toContain('Hola.');
    expect(context.messages.find(message => message.role === 'assistant')?.content).not.toContain('Seguimos caminando.');
  });

  it('does not invent playback or let a receipt mutate another generation/session', async () => {
    const turn = await store.begin(alice, input());
    await store.writeAssistant(alice, turn, 'Aquí estoy.', false);
    await store.finish(alice, turn, 'completed');
    expect((await store.context(alice)).messages.some(message => message.role === 'assistant')).toBe(false);
    await expect(store.recordPlayback({ ...alice, sessionId: 'other-session' }, turn.id,
      { heardMs: 1000, interrupted: false })).rejects.toMatchObject({ code: 'lease_lost' });
    await store.recordPlayback(alice, turn.id, { heardMs: 1000, interrupted: false });
    await store.recordPlayback(alice, turn.id, { heardMs: 1000, interrupted: false });
    await expect(store.recordPlayback(alice, turn.id, { heardMs: 1001, interrupted: false }))
      .rejects.toMatchObject({ code: 'conflict' });
    expect((await store.context(alice)).messages.find(message => message.role === 'assistant')?.content).toBe('Aquí estoy.');
  });

  it('rejects a forged spoken prefix and keeps an unresolved receipt unknown', async () => {
    const turn = await store.begin(alice, input());
    await store.writeAssistant(alice, turn, 'Hola, Diego.', false);
    await expect(store.recordPlayback(alice, turn.id, { heardMs: 1000, interrupted: true, completedText: 'Compraste algo' }))
      .rejects.toMatchObject({ code: 'invalid_input' });
    expect((await pool.query('SELECT heard_ms FROM agent_runtime.turns WHERE id=$1', [turn.id])).rows[0].heard_ms).toBeNull();
  });

  it('does not relabel a completed, acknowledged exchange as interrupted when a new message arrives', async () => {
    const previous = await store.begin(alice, input());
    await store.writeAssistant(alice, previous, 'Hola.', false);
    await store.finish(alice, previous, 'completed');
    await store.recordPlayback(alice, previous.id, { heardMs: 700, interrupted: false });
    const next = await store.begin(alice, input('Otra pregunta'));
    expect(next.interruptedTurnId).toBeNull();
    expect((await pool.query('SELECT status FROM agent_runtime.turns WHERE id=$1', [previous.id])).rows[0].status).toBe('completed');
  });

  it('settles unmeasured playback atomically before the next turn without relabeling it', async () => {
    const previous = await store.begin(alice, input());
    await store.writeAssistant(alice, previous, 'Hola. Aquí estoy.', false);
    await store.finish(alice, previous, 'completed');
    const receipt = { heardMs: null, interrupted: false, completedText: 'Hola. Aquí estoy.' };
    const next = await store.begin(alice, { ...input('Seguimos'), interruptedTurnId: previous.id, playback: receipt });
    expect(next.interruptedTurnId).toBeNull();
    expect((await pool.query('SELECT status,playback_status,heard_ms FROM agent_runtime.turns WHERE id=$1', [previous.id])).rows[0])
      .toEqual({ status: 'completed', playback_status: 'completed', heard_ms: null });
    expect((await store.context(alice)).messages.find(message => message.role === 'assistant')?.content).toBe('Hola. Aquí estoy.');
    // A delayed duplicate observation may be acknowledged, never mutate the newer turn.
    await store.recordPlayback(alice, previous.id, receipt);
    await store.finish(alice, next, 'completed');
    const third = await store.begin(alice, { ...input('Se perdió el acuse del recibo'), interruptedTurnId: previous.id, playback: receipt });
    expect(third.interruptedTurnId).toBe(next.id);
    await expect(store.recordPlayback(alice, previous.id, { ...receipt, completedText: 'Hola.' }))
      .rejects.toMatchObject({ code: 'conflict' });
  });

  it('distinguishes voice disabled from interruption and releases the audio lease', async () => {
    const turn = await store.begin(alice, input());
    await store.writeAssistant(alice, turn, 'Texto visible.', false);
    await store.finish(alice, turn, 'completed');
    await store.recordPlayback(alice, turn.id, { heardMs: 0, interrupted: false, notPlayed: true });
    const context = await store.context(alice);
    expect(context.messages.find(message => message.role === 'assistant')?.content).toBe('Texto visible.');
    const row = (await pool.query('SELECT expires_at<=clock_timestamp() AS expired FROM agent_runtime.audio_leases WHERE user_id=$1', [alice.userId])).rows[0];
    expect(row.expired).toBe(true);
    expect((await store.begin(alice, input('Siguiente'))).interruptedTurnId).toBeNull();
  });

  it('never lets a stale or malformed attached audio observation block new speech', async () => {
    const old = await store.begin(alice, input('Primera'));
    await store.writeAssistant(alice, old, 'Respuesta anterior.', false); await store.finish(alice, old, 'completed');
    await pool.query("UPDATE agent_runtime.audio_leases SET expires_at=clock_timestamp()-interval '1 second' WHERE user_id=$1", [alice.userId]);
    const newer = await store.begin(alice, input('Nueva generación'));
    await store.finish(alice, newer, 'completed');
    const stale = await store.begin(alice, { ...input('Puedo seguir hablando'), interruptedTurnId: old.id,
      playback: { heardMs: null, interrupted: false, completedText: 'Respuesta anterior.' } });
    expect(stale.created).toBe(true);
    expect((await pool.query('SELECT playback_status,heard_ms FROM agent_runtime.turns WHERE id=$1', [old.id])).rows[0])
      .toEqual({ playback_status: 'pending', heard_ms: null });
    await store.finish(alice, stale, 'completed');
    const invalid = await store.begin(alice, { ...input('Otra pregunta válida'), interruptedTurnId: stale.id,
      playback: { heardMs: null, interrupted: false } });
    expect(invalid.created).toBe(true);
    expect((await store.context(alice)).messages.filter(message => message.role === 'user').at(-1)?.content).toBe('Otra pregunta válida');
  });

  it('enforces row isolation even without user predicates', async () => {
    const a = await store.begin(alice, input('Privado de Alice'));
    await store.begin(bob, input('Privado de Bob'));
    const rows = await inAgentTransaction(pool, bob, client => client.query('SELECT content FROM agent_runtime.messages'));
    expect(rows.rows).toEqual([{ content: 'Privado de Bob' }]);
    await expect(store.recordPlayback(bob, a.id, { heardMs: 500, interrupted: true }))
      .rejects.toMatchObject({ code: 'not_found' });
  });
});
