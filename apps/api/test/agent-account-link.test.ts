import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { moveAnonymousData } from '../src/me/link-account.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { HomeArrivalStore } from '../src/agent-runtime/postgres/home-arrivals.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const source = { userId: 'link-anonymous', sessionId: 'link-source-session' };
const target = { userId: 'link-permanent', sessionId: 'link-target-session' };
const input = (text: string) => ({ clientTurnId: randomUUID(), text, surface: 'app' as const });

describe.runIf(database)('atomic anonymous-account linking with the persistent engine', () => {
  const pool = database?.pool!, store = new AgentConversationStore(pool);
  beforeAll(async () => { await database!.migrate(); });
  beforeEach(async () => {
    await pool.query('TRUNCATE agent_runtime.conversations CASCADE');
    await pool.query('DELETE FROM agent_runtime.home_arrivals WHERE user_id IN($1,$2)', [source.userId,target.userId]);
    for (const [person, anonymous] of [[source, true], [target, false]] as const) {
      await pool.query(`INSERT INTO public."user"(id,name,email,is_anonymous) VALUES($1,$1,$2,$3)
        ON CONFLICT(id) DO UPDATE SET is_anonymous=excluded.is_anonymous`, [person.userId, `${person.userId}@agent.invalid`, anonymous]);
      await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
        ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [person.sessionId, person.userId]);
    }
  });
  afterAll(async () => { await pool.end(); });

  it('preserves literal history and its root when BetterAuth deletes the old anonymous user', async () => {
    const turn = await store.begin(source, input('Me gusta caminar por la mañana.'));
    await store.writeAssistant(source, turn, 'Podemos hacerlo juntos.', false);
    await store.finish(source, turn, 'completed');
    await store.recordPlayback(source, turn.id, { heardMs: 1400, interrupted: false });
    await moveAnonymousData(database!.db, source.userId, target.userId);
    await pool.query('DELETE FROM public."user" WHERE id=$1', [source.userId]);
    const context = await store.context(target);
    expect(context.root.id).toBe(turn.conversationId);
    expect(context.root.contextEpoch).toBeGreaterThan(turn.contextEpoch);
    expect(context.messages.map(message => message.content)).toEqual(['Me gusta caminar por la mañana.', 'Podemos hacerlo juntos.']);
    const next = await store.begin(target, input('Seguimos'));
    expect(next.conversationId).toBe(turn.conversationId);
    expect(next.contextEpoch).toBe(context.root.contextEpoch);
  });

  it('merges active histories and invalidates derived coverage instead of hiding older incoming turns', async () => {
    const incoming = await store.begin(source, input('Conversación anónima anterior.'));
    const existing = await store.begin(target, input('Conversación de la cuenta guardada.'));
    await pool.query(`INSERT INTO agent_runtime.checkpoints(user_id,conversation_id,context_epoch,through_cursor,summary)
      VALUES($1,$2,$3,$4,'Resumen previo')`, [target.userId, existing.conversationId, existing.contextEpoch, existing.sourceCursor]);
    await moveAnonymousData(database!.db, source.userId, target.userId);
    const context = await store.context(target);
    expect(context.root.id).toBe(existing.conversationId);
    expect(context.checkpoint.revision).toBe(0);
    expect(context.messages.map(message => message.content)).toEqual(['Conversación anónima anterior.', 'Conversación de la cuenta guardada.']);
    await expect(store.fence(source, incoming)).rejects.toMatchObject({ code: 'lease_lost' });
    await expect(store.fence(target, existing)).rejects.toMatchObject({ code: 'lease_lost' });
    expect((await pool.query('SELECT expires_at<clock_timestamp() AS expired FROM public.session WHERE id=$1', [source.sessionId])).rows[0].expired).toBe(true);
  });

  it('keeps the already curated common prefix when both histories were covered', async () => {
    const incoming = await store.begin(source, input('Ya fue revisado.'));
    const existing = await store.begin(target, input('También fue revisado.'));
    for (const [person, turn] of [[source, incoming], [target, existing]] as const) {
      await store.finish(person, turn, 'completed');
      await pool.query(`INSERT INTO agent_runtime.curator_state(user_id,conversation_id,context_epoch,through_cursor)
        VALUES($1,$2,$3,$4)`, [person.userId, turn.conversationId, turn.contextEpoch, turn.sourceCursor]);
    }
    await moveAnonymousData(database!.db, source.userId, target.userId);
    expect(Number((await pool.query('SELECT through_cursor FROM agent_runtime.curator_state WHERE user_id=$1', [target.userId])).rows[0].through_cursor))
      .toBe(existing.sourceCursor);
  });

  it('never skips an uncovered incoming source when the target already has later curated history', async () => {
    const incoming = await store.begin(source, input('Todavía no revisado.'));
    const existing = await store.begin(target, input('Revisado después.'));
    await pool.query(`INSERT INTO agent_runtime.curator_state(user_id,conversation_id,context_epoch,through_cursor)
      VALUES($1,$2,$3,$4)`, [target.userId, existing.conversationId, existing.contextEpoch, existing.sourceCursor]);
    await moveAnonymousData(database!.db, source.userId, target.userId);
    expect(Number((await pool.query('SELECT through_cursor FROM agent_runtime.curator_state WHERE user_id=$1', [target.userId])).rows[0].through_cursor))
      .toBeLessThan(incoming.sourceCursor);
  });

  it('requires every owned agent table to have an explicit account-link ownership policy', async () => {
    const tables = (await pool.query(`SELECT c.table_name FROM information_schema.columns c
      JOIN information_schema.tables t USING(table_schema,table_name)
      WHERE c.table_schema='agent_runtime' AND c.column_name='user_id' AND t.table_type='BASE TABLE' ORDER BY c.table_name`))
      .rows.map(row => row.table_name);
    // History moves; admitted greetings merge without authority; derived coverage is rebuilt; Ops privileges stay.
    const moved = ['conversations','turns','messages','tool_calls','tool_results','model_inputs','tool_inclusions',
      'context_events','model_events','provider_attempts','trace_events','trace_payloads','memories','jobs','job_events','job_deliveries'];
    const rebuilt = ['conversation_roots','audio_leases','checkpoints','curator_state'];
    const discarded = ['view_actions'];
    expect(tables).toEqual([...moved,...rebuilt,...discarded,'home_arrivals','ops_operators'].sort());
  });

  it.each([
    ['started','none'],['spoken','pending'],['pending','started'],
    ['started','started'],['pending','none'],['pending','pending'],
  ] as const)('merges greeting admission %s → %s without transferring pending authority', async (incoming,existing) => {
    const arrivals = new HomeArrivalStore(pool);
    const from = (await arrivals.offer(source))!;
    if (incoming !== 'pending') await arrivals.start(source,from.id);
    if (incoming === 'spoken') {
      await arrivals.receipt(source,from.id,'presented');
      await arrivals.receipt(source,from.id,'spoken');
    }
    const to = existing === 'none' ? null : (await arrivals.offer(target))!;
    if (existing === 'started') await arrivals.start(target,to!.id);
    await moveAnonymousData(database!.db,source.userId,target.userId);
    await pool.query('DELETE FROM public."user" WHERE id=$1',[source.userId]);
    const admitted = incoming !== 'pending' || existing === 'started';
    const row = (await pool.query('SELECT * FROM agent_runtime.home_arrivals WHERE user_id=$1',[target.userId])).rows[0];
    expect(Boolean(row?.started_at)).toBe(admitted);
    if (admitted) {
      expect(await arrivals.offer(target)).toBeNull();
      if (existing !== 'started') expect(row.session_id).toBeNull();
    } else expect(await arrivals.offer(target)).not.toBeNull();
    if (to && existing === 'pending') await expect(arrivals.start(target,to.id)).rejects.toMatchObject({code:'not_found'});
    // El saludo mostrado pasa a la cuenta como palabras del personaje, tras el aviso de llegada.
    if (incoming === 'spoken') expect((await store.context(target)).messages.map(m => [m.provenance, m.role])).toEqual([['server_event', 'user'], ['assistant', 'assistant']]);
  });

  it('never transfers operator privileges and rejects linking a nonanonymous owner', async () => {
    await store.begin(source, input('Mi conversación'));
    await pool.query("INSERT INTO agent_runtime.ops_operators(user_id,role) VALUES($1,'admin') ON CONFLICT DO NOTHING", [source.userId]);
    await moveAnonymousData(database!.db, source.userId, target.userId);
    expect((await pool.query('SELECT * FROM agent_runtime.ops_operators WHERE user_id=$1', [target.userId])).rowCount).toBe(0);
    await expect(moveAnonymousData(database!.db, target.userId, source.userId)).rejects.toMatchObject({ cause: { message: 'invalid_personal_account_link' } });
    expect((await store.context(target)).messages[0]?.content).toBe('Mi conversación');
  });

  it('rolls back the entire link if two clients supplied the same turn identifier', async () => {
    const sameId = randomUUID();
    const a = await store.begin(source, { ...input('Del anónimo'), clientTurnId: sameId });
    const b = await store.begin(target, { ...input('De la cuenta'), clientTurnId: sameId });
    await expect(moveAnonymousData(database!.db, source.userId, target.userId)).rejects.toThrow();
    expect((await store.context(source)).root.id).toBe(a.conversationId);
    expect((await store.context(target)).root.id).toBe(b.conversationId);
    await expect(store.fence(source, a)).resolves.toBeUndefined();
    await expect(store.fence(target, b)).resolves.toBeUndefined();
  });
});
