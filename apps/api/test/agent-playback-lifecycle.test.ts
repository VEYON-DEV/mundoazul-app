import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { AgentTurnLifecycle } from '../src/agent-runtime/postgres/turn-lifecycle.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
describe.runIf(database)('playback ownership renewal on PostgreSQL', () => {
  const pool = database?.pool!, store = new AgentConversationStore(pool), lifecycle = new AgentTurnLifecycle(pool);
  const person = { userId: `playback-${randomUUID()}`, sessionId: `playback-${randomUUID()}` };
  beforeAll(async () => {
    await database!.migrate();
    await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2)', [person.userId, `${person.userId}@agent.invalid`]);
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')`,
      [person.sessionId, person.userId]);
  });
  afterAll(async () => { await pool.end(); });
  it('extends only the current owner on actual player start and never treats start as heard audio', async () => {
    const turn = await store.begin(person, { clientTurnId: randomUUID(), text: 'Hola', surface: 'app' });
    await pool.query("UPDATE agent_runtime.audio_leases SET expires_at=clock_timestamp()+interval '2 seconds' WHERE user_id=$1", [person.userId]);
    await expect(lifecycle.started({ ...person, sessionId: 'foreign-session' }, turn.id)).rejects.toMatchObject({ code: 'lease_lost' });
    await lifecycle.started(person, turn.id);
    const row = (await pool.query(`SELECT l.expires_at>clock_timestamp()+interval '80 seconds' AS renewed,t.heard_ms,t.playback_status
      FROM agent_runtime.audio_leases l JOIN agent_runtime.turns t ON t.id=l.turn_id WHERE l.user_id=$1`, [person.userId])).rows[0];
    expect(row).toEqual({ renewed: true, heard_ms: null, playback_status: 'pending' });
    await store.writeAssistant(person, turn, 'Hola.', false); await store.finish(person, turn, 'completed');
    await store.recordPlayback(person, turn.id, { heardMs: null, interrupted: false, completedText: 'Hola.' });
    await expect(lifecycle.started(person, turn.id)).rejects.toMatchObject({ code: 'lease_lost' });
    const next = await store.begin(person, { clientTurnId: randomUUID(), text: 'Otra pregunta', surface: 'app' });
    await expect(lifecycle.started(person, turn.id)).rejects.toMatchObject({ code: 'lease_lost' });
    expect(next.interruptedTurnId).toBeNull();
  });
  it('records first HTTP output separately from playback and never retargets a late observation', async () => {
    const turn = await store.begin(person, { clientTurnId: randomUUID(), text: 'Otra respuesta', surface: 'app' });
    await store.writeAssistant(person, turn, 'Texto de prueba.', false); await store.finish(person, turn, 'completed');
    const at = new Date();
    await lifecycle.audioOutput(person, turn.id, { at, firstAudioMs: 63 });
    await store.recordPlayback(person, turn.id, { heardMs: 1200, interrupted: false });
    const next = await store.begin(person, { clientTurnId: randomUUID(), text: 'Nuevo turno', surface: 'app' });
    await lifecycle.audioOutput(person, turn.id, { at: new Date(at.getTime()+100), firstAudioMs: 4 });
    const previous = (await pool.query('SELECT audio_sent_at,audio_duration_ms,metrics FROM agent_runtime.turns WHERE id=$1', [turn.id])).rows[0];
    expect(previous).toEqual({ audio_sent_at: at, audio_duration_ms: 1200, metrics: { tts_first_audio_ms: 63 } });
    expect((await pool.query('SELECT audio_sent_at,metrics FROM agent_runtime.turns WHERE id=$1', [next.id])).rows[0])
      .toEqual({ audio_sent_at: null, metrics: {} });
  });

});
