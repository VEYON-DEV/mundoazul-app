import { randomUUID } from 'node:crypto';
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { limaDate } from '@mundoazul/shared';
import { PersonalFactStore } from '../src/personalization/fact-store.js';
import { JourneyStore } from '../src/personalization/journey-store.js';
import { PersonalPlanExecutionStore } from '../src/personalization/plan-execution-store.js';
import { JuegoService } from '../src/juego/juego.service.js';
import { agentTestDatabase } from './agent-test-db.js';

const database=agentTestDatabase(),person={userId:'plan-run-one',sessionId:'plan-run-session'};
describe.runIf(database)('plan activity execution freezes its source and records completion once',()=>{
  const pool=database?.pool!,journey=new JourneyStore(pool),runs=new PersonalPlanExecutionStore(pool),game=new JuegoService(database?.db!);
  beforeAll(async()=>{
    await database!.migrate();
    await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[person.userId,'plan-run@example.invalid']);
  });
  beforeEach(async()=>{
    await pool.query('TRUNCATE public.activity_log,public.stats,public.rewards,personalization.journey_state,personalization.person_state,personalization.personal_facts,personalization.personal_operations CASCADE');
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[person.sessionId,person.userId]);
  });
  afterAll(async()=>{await pool.end();});
  async function plan(){
    const draft=await journey.write(person,{operationId:randomUUID(),expectedRevision:0,change:{type:'propose_plan',startDate:limaDate(),days:2}});
    const active=await journey.write(person,{operationId:randomUUID(),expectedRevision:1,change:{type:'activate_plan',planId:draft.snapshot.plans[0]!.id}});
    return active.snapshot.plans[0]!;
  }
  it('starting is inert for progress; repeated start retains the identical immutable source',async()=>{
    const active=await plan(),request={operationId:randomUUID(),itemId:active.items[0]!.id};
    const run=await runs.start(person,request);
    expect(run).toMatchObject({planId:active.id,planVersion:active.version,itemId:request.itemId,activityId:active.items[0]!.activityId,mode:active.items[0]!.mode});
    expect(await runs.start(person,request)).toEqual(run);
    expect((await pool.query('SELECT count(*)::int AS n FROM public.activity_log WHERE user_id=$1',[person.userId])).rows[0].n).toBe(0);
    await new PersonalFactStore(pool).write(person,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'available_minutes',value:30},source:{kind:'manual'},authorization:'explicit_request'});
    expect(await runs.read(person,run.id)).toEqual(run);
    await expect(runs.start(person,{...request,operationId:randomUUID()})).rejects.toMatchObject({code:'stale_plan'});
  });
  it('rejects foreign sessions, items from another day, and changed reuse of a start operation',async()=>{
    const active=await plan(),request={operationId:randomUUID(),itemId:active.items[0]!.id};
    await expect(runs.start({...person,sessionId:'foreign'},request)).rejects.toMatchObject({code:'session_expired'});
    const tomorrow=active.items.find(i=>i.date!==limaDate())!;
    await expect(runs.start(person,{...request,itemId:tomorrow.id})).rejects.toMatchObject({code:'invalid_transition'});
    await runs.start(person,request);
    await expect(runs.start(person,{...request,itemId:tomorrow.id})).rejects.toMatchObject({code:'operation_conflict'});
  });
  it('finishes the frozen execution after a ficha edit, and exact completion retry cannot award twice',async()=>{
    const active=await plan(),run=await runs.start(person,{operationId:randomUUID(),itemId:active.items[0]!.id});
    await new PersonalFactStore(pool).write(person,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'available_minutes',value:30},source:{kind:'manual'},authorization:'explicit_request'});
    const input={executionId:run.id,score:80};
    const first=await game.complete(person.userId,run.activityId,input,person.sessionId);
    expect(await game.complete(person.userId,run.activityId,input,person.sessionId)).toEqual(first);
    expect((await pool.query('SELECT count(*)::int AS n FROM public.activity_log WHERE user_id=$1',[person.userId])).rows[0].n).toBe(1);
    await expect(game.complete(person.userId,run.activityId,{...input,score:90},person.sessionId)).rejects.toMatchObject({status:409});
    await expect(game.complete(person.userId,'rutina',input,person.sessionId)).rejects.toMatchObject({status:409});
  });
});
