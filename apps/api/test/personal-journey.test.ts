import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, describe, expect, it } from 'vitest';
import { PersonalFactStore } from '../src/personalization/fact-store.js';
import { JourneyStore } from '../src/personalization/journey-store.js';
import { inAgentTransaction } from '../src/agent-runtime/postgres/transaction.js';
import { agentTestDatabase } from './agent-test-db.js';

const database = agentTestDatabase();
const owner = { userId: 'journey-one', sessionId: 'journey-session-one' };
const other = { userId: 'journey-two', sessionId: 'journey-session-two' };
const goal = { title: 'Aprender a comunicarme', description: 'Práctica elegida por mí', priority: 1,
  milestones: [{ title: 'Practicar el chat', activityId: 'mensaje' }, { title: 'Enviar por mi cuenta en la app real', activityId: null }] };
const create = (expectedRevision = 0) => ({ operationId: randomUUID(), expectedRevision, change: { type: 'create_goal', goal } });

describe.runIf(database)('personal goals, notes and plans in isolated PostgreSQL', () => {
  const pool = database?.pool!, store = new JourneyStore(pool);
  beforeAll(async () => {
    await database!.migrate();
    for (const user of [owner, other]) await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',
      [user.userId, `${user.userId}@example.invalid`]);
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE public.activity_log,personalization.journey_state,personalization.personal_facts,personalization.person_state,agent_runtime.conversations CASCADE');
    for (const user of [owner, other]) await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at)
      VALUES($1,$1,$2,clock_timestamp()+interval '1 hour') ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [user.sessionId, user.userId]);
  });
  afterAll(async () => { await pool.end(); });
  it('creates a draft with real steps and one minimal silent event; identical retry is inert', async () => {
    const request = create(), first = await store.write(owner, request);
    expect(first).toMatchObject({ applied: true, snapshot: { revision: 1, goals: [{ alias: 'objetivo-1', state: 'draft', milestones: [
      { activityId: 'mensaje', state: 'pending' }, { activityId: null, state: 'pending' },
    ] }] } });
    expect((await store.write(owner, request)).applied).toBe(false);
    const events = (await pool.query('SELECT content FROM agent_runtime.context_events WHERE user_id=$1', [owner.userId])).rows;
    expect(events).toHaveLength(1); expect(JSON.stringify(events)).not.toContain(goal.title);
    await expect(store.write(owner, { ...request, change: { ...request.change, goal: { ...goal, title: 'Otro' } } })).rejects.toMatchObject({ code: 'operation_conflict' });
  });
  it('fences concurrent revisions, foreign IDs and expired/cross-owner sessions', async () => {
    const pair = await Promise.allSettled([store.write(owner, create()), store.write(owner, create())]);
    expect(pair.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    expect(pair.find(x => x.status === 'rejected')).toMatchObject({ reason: { code: 'conflict' } });
    const saved = await store.read(owner), id = saved.goals[0]!.id;
    expect((await store.read(other)).goals).toEqual([]);
    expect(await inAgentTransaction(pool, other, async c => (await c.query('SELECT * FROM personalization.personal_goals')).rows)).toEqual([]);
    await expect(store.write(other, { operationId: randomUUID(), expectedRevision: 0, change: { type: 'delete_goal', goalId: id } })).rejects.toMatchObject({ code: 'not_found' });
    await expect(store.read({ ...owner, sessionId: other.sessionId })).rejects.toMatchObject({ code: 'session_expired' });
  });
  it('keeps self-report evidence distinct and retractable without awarding any credits', async () => {
    const first = await store.write(owner, create()), milestoneId = first.snapshot.goals[0]!.milestones[1]!.id;
    const progress = await store.write(owner, { operationId: randomUUID(), expectedRevision: 1,
      change: { type: 'record_progress', milestoneId, outcome: 'completed', note: 'Lo hice fuera de la app' } });
    const step = progress.snapshot.goals[0]!.milestones[1]!;
    expect(step.state).toBe('completed'); expect(step.entries[0]).toMatchObject({ kind: 'self_report', activityLogId: null });
    expect(progress.snapshot.goals[0]!.state).toBe('draft');
    const retracted = await store.write(owner, { operationId: randomUUID(), expectedRevision: 2,
      change: { type: 'retract_entry', entryId: step.entries[0]!.id } });
    expect(retracted.snapshot.goals[0]!.milestones[1]!.state).toBe('pending');
    expect((await pool.query('SELECT count(*)::int AS n FROM public.rewards WHERE user_id=$1', [owner.userId])).rows[0].n).toBe(0);
  });
  it('scrubs deleted goal text, step notes and old digests; retries never restore it', async () => {
    const request = create(), first = await store.write(owner, request), goalId = first.snapshot.goals[0]!.id;
    await store.write(owner, { operationId: randomUUID(), expectedRevision: 1, change: { type: 'record_progress',
      milestoneId: first.snapshot.goals[0]!.milestones[0]!.id, outcome: 'progress', note: 'Detalle privado ficticio' } });
    const deleted = await store.write(owner, { operationId: randomUUID(), expectedRevision: 2, change: { type: 'delete_goal', goalId } });
    expect(deleted.snapshot.goals).toEqual([]);
    expect((await store.write(owner, request)).snapshot.goals).toEqual([]);
    const values = await pool.query('SELECT title,description FROM personalization.personal_goals WHERE user_id=$1', [owner.userId]);
    expect(values.rows).toEqual([{ title: null, description: null }]);
    expect((await pool.query('SELECT request_digest FROM personalization.journey_operations WHERE user_id=$1', [owner.userId])).rows.every(r => r.request_digest === null)).toBe(true);
  });
  it('notes survive reload, correction retires the old request and deletion removes the body', async () => {
    const request = { operationId: randomUUID(), expectedRevision: 0, change: { type: 'save_note', title: 'Mi nota', body: 'Texto privado ficticio' } };
    const saved = await store.write(owner, request), noteId = saved.snapshot.notes[0]!.id;
    const edited = await store.write(owner, { operationId: randomUUID(), expectedRevision: 1, change: { type: 'save_note', noteId, title: 'Mi nota', body: 'Corrección ficticia' } });
    expect((await store.read(owner)).notes).toEqual(edited.snapshot.notes);
    expect((await store.write(owner, request)).snapshot.notes[0]!.body).toBe('Corrección ficticia');
    await store.write(owner, { operationId: randomUUID(), expectedRevision: 2, change: { type: 'delete_note', noteId } });
    expect((await store.read(owner)).notes).toEqual([]);
    expect((await pool.query('SELECT title,body FROM personalization.notebook_notes WHERE user_id=$1', [owner.userId])).rows).toEqual([{ title: null, body: null }]);
  });
  it('drafts a catalog-only plan and rejects activation after the source ficha changes', async () => {
    const first = await store.write(owner, create()), goalId = first.snapshot.goals[0]!.id;
    await store.write(owner, { operationId: randomUUID(), expectedRevision: 1, change: { type: 'set_goal_state', goalId, state: 'active' } });
    const plan = await store.write(owner, { operationId: randomUUID(), expectedRevision: 2, change: { type: 'propose_plan', startDate: '2026-10-30', days: 3 } });
    expect(plan.snapshot.plans[0]).toMatchObject({ state: 'draft', rulesVersion: 'personal-plan-1', factsRevision: 0 });
    expect(plan.snapshot.plans[0]!.items.every(i => i.activityId === 'mensaje')).toBe(true);
    await new PersonalFactStore(pool).write(owner,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'available_minutes',value:30},source:{kind:'manual'},authorization:'explicit_request'});
    await expect(store.write(owner, { operationId: randomUUID(), expectedRevision: 3,
      change: { type: 'activate_plan', planId: plan.snapshot.plans[0]!.id } })).rejects.toMatchObject({ code: 'stale_plan' });
    expect((await store.read(owner)).plans[0]).toMatchObject({state:'draft',outdated:true});
  });
  it('records a finished activity beyond its credit cap without completing an external step',async()=>{
    const first=await store.write(owner,create()),goalId=first.snapshot.goals[0]!.id;
    await store.write(owner,{operationId:randomUUID(),expectedRevision:1,change:{type:'set_goal_state',goalId,state:'active'}});
    const logId=randomUUID();
    await pool.query(`INSERT INTO public.activity_log(id,user_id,activity_id,island,day,energy,credits,counted)
      VALUES($1,$2,'mensaje','digital','2026-10-30',0,0,false)`,[logId,owner.userId]);
    const result=await store.read(owner),goal=result.goals[0]!;
    expect(goal.milestones[0]).toMatchObject({state:'completed',entries:[{kind:'activity_record',activityLogId:logId}]});
    expect(goal.milestones[1]!.state).toBe('pending');expect(goal.state).toBe('active');
    await pool.query(`INSERT INTO public.activity_log(user_id,activity_id,island,day,energy,credits,counted)
      VALUES($1,'mensaje','digital','2026-10-30',0,0,false)`,[owner.userId]);
    expect((await store.read(owner)).goals[0]!.milestones[0]!.entries).toHaveLength(1);
  });
  it('does not mark a future plan day complete when today has one activity record',async()=>{
    const first=await store.write(owner,create());
    await store.write(owner,{operationId:randomUUID(),expectedRevision:1,change:{type:'set_goal_state',goalId:first.snapshot.goals[0]!.id,state:'active'}});
    const plan=await store.write(owner,{operationId:randomUUID(),expectedRevision:2,change:{type:'propose_plan',startDate:'2026-10-30',days:2}});
    await store.write(owner,{operationId:randomUUID(),expectedRevision:3,change:{type:'activate_plan',planId:plan.snapshot.plans[0]!.id}});
    await pool.query(`INSERT INTO public.activity_log(user_id,activity_id,island,day,energy,credits,counted)
      VALUES($1,'mensaje','digital','2026-10-30',40,40,true)`,[owner.userId]);
    const items=(await store.read(owner)).plans[0]!.items;
    expect(items.map(i=>[i.date,i.state])).toEqual([['2026-10-30','completed'],['2026-10-31','pending']]);
  });
});
