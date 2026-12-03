import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/env.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { AgentActivityStore } from '../src/agent-runtime/postgres/activity.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { AgentJobStore, insertAgentJob } from '../src/agent-runtime/postgres/jobs.js';
import { AgentAttemptStore } from '../src/agent-runtime/postgres/attempts.js';
import { retryAgentCheckpoint } from '../src/agent-runtime/postgres/memory-repair.js';
import { inAgentTransaction } from '../src/agent-runtime/postgres/transaction.js';
import { runtimeCredentials, runtimeDefaults, INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { checkpointHandler, curatorHandler } from '../src/agent-runtime/jobs/memory-handlers.js';
import type { StepModel } from '../src/agent-runtime/engine/model.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const person = { userId: 'memory-recovery-person', sessionId: 'memory-recovery-session' };
const operator = { userId: 'memory-recovery-operator', sessionId: 'memory-recovery-operator-session' };
const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_URL: 'http://localhost:3100',
  BETTER_AUTH_SECRET: 'x'.repeat(32), ANTHROPIC_API_KEY: 'synthetic-unused' });

describe.runIf(database)('memory recovery regressions without provider traffic', () => {
  const pool = database?.pool!, conversations = new AgentConversationStore(pool), activity = new AgentActivityStore(pool);
  const runtime = new AgentRuntimeStore(pool, runtimeCredentials(env), INSTALLED_AGENT_TOOLS);
  const jobs = new AgentJobStore(pool), attempts = new AgentAttemptStore(pool);
  const step = vi.fn<StepModel['step']>(async (_input, _signal, delta) => {
    await delta('{"summary":"Continuar la actividad."}'); return { usage: {}, toolCalls: [] };
  });
  const dependencies = { pool, jobs, attempts, models: { create: () => ({ provider: 'fake', model: 'fake', step }) } };
  beforeAll(async () => { await database!.migrate(); await runtime.seed(runtimeDefaults(env)); });
  beforeEach(async () => {
    await pool.query('TRUNCATE agent_runtime.conversations CASCADE'); step.mockClear();
    for (const owner of [person, operator]) {
      await pool.query('INSERT INTO public."user"(id,name,email,is_anonymous) VALUES($1,$1,$2,false) ON CONFLICT DO NOTHING', [owner.userId, `${owner.userId}@agent.invalid`]);
      await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
        ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [owner.sessionId, owner.userId]);
    }
    await pool.query("INSERT INTO agent_runtime.ops_operators(user_id,role) VALUES($1,'admin') ON CONFLICT(user_id) DO UPDATE SET role='admin'", [operator.userId]);
  });
  afterAll(async () => { await pool.end(); });
  const source = async (text: string, response = 'Continuamos.') => {
    const turn = await conversations.begin(person, { clientTurnId: randomUUID(), text, surface: 'app' });
    await conversations.writeAssistant(person, turn, response, false); await conversations.finish(person, turn, 'completed');
    return turn;
  };
  const queue = async (kind: 'checkpoint.compact' | 'memory.curate', turn: Awaited<ReturnType<typeof source>>) => {
    const snapshot = await runtime.readForTurn(person);
    await inAgentTransaction(pool, person, async client => {
      const table = kind === 'checkpoint.compact' ? 'checkpoints' : 'curator_state';
      await client.query(`INSERT INTO agent_runtime.${table}(user_id,conversation_id,context_epoch) VALUES($1,$2,$3)`, [person.userId, turn.conversationId, turn.contextEpoch]);
      if (kind === 'checkpoint.compact') await client.query('UPDATE agent_runtime.checkpoints SET pressure_target=$2 WHERE user_id=$1', [person.userId, turn.sourceCursor]);
      await insertAgentJob(client, { identity: person, conversationId: turn.conversationId, epoch: turn.contextEpoch, turnId: turn.id,
        key: randomUUID(), kind, label: 'Prueba de recuperación', payload: kind === 'checkpoint.compact' ? { target: turn.sourceCursor } : {}, runtime: snapshot, ttlSeconds: 86400 });
    });
    if (kind === 'memory.curate') await pool.query("UPDATE agent_runtime.conversation_roots SET last_activity_at=clock_timestamp()-interval '20 minutes' WHERE user_id=$1", [person.userId]);
    return (await jobs.claim(randomUUID()))!;
  };

  for (const kind of ['checkpoint.compact', 'memory.curate'] as const) it(`advances ${kind} over an oversized source with explicit omission and no paid call`, async () => {
    const text = '界'.repeat(8000), response = 'b'.repeat(7000), turn = await source(text, response);
    const claim = await queue(kind, turn);
    const handler = kind === 'checkpoint.compact' ? checkpointHandler(dependencies) : curatorHandler(dependencies);
    const result = await handler(claim, new AbortController().signal);
    expect(result.result).toContain('omitieron por tamaño');
    expect(await jobs.complete(claim, result)).toBe(true);
    const table = kind === 'checkpoint.compact' ? 'checkpoints' : 'curator_state';
    expect(Number((await pool.query(`SELECT through_cursor FROM agent_runtime.${table} WHERE user_id=$1`, [person.userId])).rows[0].through_cursor)).toBe(turn.sourceCursor);
    expect(step).not.toHaveBeenCalled();
    expect((await pool.query('SELECT content FROM agent_runtime.messages WHERE turn_id=$1 ORDER BY role DESC', [turn.id])).rows.map(row => row.content)).toEqual([text, response]);
  });

  it('does not omit short user speech from curation because the assistant or tools were large', async () => {
    const turn = await source('Me gusta caminar.', 'b'.repeat(7000));
    // A tool result makes the complete exchange larger than the checkpoint's batch limit.
    await pool.query(`INSERT INTO agent_runtime.tool_calls(user_id,conversation_id,turn_id,context_epoch,step,ordinal,call_id,name,call,status)
      VALUES($1,$2,$3,$4,0,1,'large-memory-result','recordar',$5,'completed')`, [person.userId, turn.conversationId, turn.id, turn.contextEpoch,
      JSON.stringify({ id: 'large-memory-result', name: 'recordar', input: { query: 'caminar' } })]);
    const activityId = (await pool.query('SELECT id FROM agent_runtime.tool_calls WHERE turn_id=$1', [turn.id])).rows[0].id;
    await pool.query('INSERT INTO agent_runtime.tool_results(activity_id,user_id,result) VALUES($1,$2,$3)', [activityId, person.userId, JSON.stringify('c'.repeat(6000))]);
    step.mockImplementationOnce(async (_input, _signal, delta) => { await delta('{"facts":[]}'); return { usage: {}, toolCalls: [] }; });
    const claim = await queue('memory.curate', turn);
    const result = await curatorHandler(dependencies)(claim, new AbortController().signal);
    expect(result.result).not.toContain('omitieron');
    expect(step).toHaveBeenCalledTimes(1);
    expect(step.mock.calls[0]![0].messages[0]!.content).toContain('Me gusta caminar.');
    expect(await jobs.complete(claim, result)).toBe(true);
  });

  it('persists a failure result and reconciles orphaned calls without executing them again', async () => {
    const turn = await conversations.begin(person, { clientTurnId: randomUUID(), text: 'Busca algo', surface: 'app' });
    const failed = await activity.admit(person, turn, 0, 1, { id: 'failed-call', name: 'recordar', input: { query: 'caminar' } });
    await activity.fail(person, turn, failed, false);
    const orphaned = await activity.admit(person, turn, 1, 2, { id: 'orphan-call', name: 'preparar_trabajo', input: { tema: 'agua', titulo: 'Agua' } });
    await conversations.finish(person, turn, 'cancelled'); await jobs.sweep();
    const row = (await pool.query('SELECT complete FROM agent_runtime.canonical_context_entries WHERE source_id=$1', [turn.id])).rows[0];
    expect(row.complete).toBe(true);
    expect((await pool.query('SELECT c.status,r.result FROM agent_runtime.tool_calls c JOIN agent_runtime.tool_results r ON r.activity_id=c.id WHERE c.id=$1', [orphaned])).rows[0])
      .toMatchObject({ status: 'unknown', result: expect.stringContaining('sin confirmar') });
    expect(step).not.toHaveBeenCalled();
  });

  it('keeps a paid failed checkpoint blocked until an audited, explicit admin retry', async () => {
    const turn = await source('Continuemos la actividad.'); const claim = await queue('checkpoint.compact', turn);
    const snapshot = await runtime.readForTurn(person);
    const paid = await attempts.admit(person, null, snapshot, 'checkpoint', claim.id);
    await attempts.settle(person, paid, { status: 'failed', usage: {}, durationMs: 1, code: 'invalid_response' });
    await jobs.fail(claim, 'invalid_output', false);
    const row = (await pool.query('SELECT * FROM agent_runtime.checkpoints WHERE user_id=$1', [person.userId])).rows[0];
    expect(row.blocked_reason).toBe('invalid_output');
    await expect(retryAgentCheckpoint(pool, person, person.userId, 0, 'No autorizado', snapshot)).rejects.toMatchObject({ code: 'forbidden' });
    const accepted = await retryAgentCheckpoint(pool, operator, person.userId, 0, 'Corregimos el modelo; repetir con costo explícito', snapshot);
    expect(accepted.status).toBe('accepted');
    await expect(retryAgentCheckpoint(pool, operator, person.userId, 0, 'No repetir dos veces', snapshot)).rejects.toMatchObject({ code: 'conflict' });
    expect((await pool.query("SELECT * FROM agent_runtime.ops_audit_events WHERE action='checkpoint.retry' AND target=$1", [person.userId])).rowCount).toBeGreaterThanOrEqual(1);
    expect((await pool.query('SELECT * FROM agent_runtime.provider_attempts WHERE user_id=$1', [person.userId])).rowCount).toBe(1);
    expect(step).not.toHaveBeenCalled();
  });
});
