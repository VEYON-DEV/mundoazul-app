import { randomUUID } from 'node:crypto';
import { limaDate } from '@mundoazul/shared';
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { JourneyStore } from '../src/personalization/journey-store.js';
import { PersonalFactStore } from '../src/personalization/fact-store.js';
import { moveAnonymousData } from '../src/me/link-account.js';
import { agentTestDatabase } from './agent-test-db.js';
const database=agentTestDatabase(),owner={userId:'journey-regression-one',sessionId:'journey-regression-session'},target={userId:'journey-regression-two',sessionId:'journey-regression-target-session'};
describe.runIf(database)('independent review regressions for notebook continuity, privacy and account linking',()=>{
  const pool=database?.pool!,store=new JourneyStore(pool),facts=new PersonalFactStore(pool);
  beforeAll(async()=>{await database!.migrate();for(const p of[owner,target])await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[p.userId,p.userId+'@example.invalid']);});
  beforeEach(async()=>{
    await pool.query('TRUNCATE public.activity_log,personalization.journey_state,personalization.person_state,personalization.personal_facts,personalization.personal_operations CASCADE');
    await pool.query('UPDATE public."user" SET is_anonymous=(id=$1) WHERE id=ANY($2::text[])',[owner.userId,[owner.userId,target.userId]]);
    for(const p of[owner,target])await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[p.sessionId,p.userId]);
  });
  afterAll(async()=>{await pool.end();});
  async function goal(){
    const saved=await store.write(owner,{operationId:randomUUID(),expectedRevision:0,change:{type:'create_goal',goal:{title:'Práctica ficticia',milestones:[{title:'Practicar',activityId:'mensaje'}]}}});
    return store.write(owner,{operationId:randomUUID(),expectedRevision:1,change:{type:'set_goal_state',goalId:saved.snapshot.goals[0]!.id,state:'active'}});
  }
  it('survives 500 self-reports followed by an actual completion and reports bounded recent history',async()=>{
    const active=await goal(),step=active.snapshot.goals[0]!.milestones[0]!;
    await pool.query(`INSERT INTO personalization.milestone_entries(user_id,entry_id,milestone_id,kind,outcome,note)
      SELECT $1,gen_random_uuid(),$2,'self_report','progress','' FROM generate_series(1,500)`,[owner.userId,step.id]);
    await pool.query(`INSERT INTO public.activity_log(user_id,activity_id,island,day,energy,credits,counted) VALUES($1,'mensaje','digital',$2,0,0,false)`,[owner.userId,limaDate()]);
    const result=(await store.read(owner)).goals[0]!.milestones[0]!;
    expect(result.state).toBe('completed');expect(result.entriesTotal).toBe(501);expect(result.entriesTruncated).toBe(true);expect(result.entries.length).toBeLessThanOrEqual(200);
    const seen=new Set<string>();let cursor:string|undefined;
    do{const page=await store.history(owner,step.id,cursor);for(const entry of page.entries){expect(seen.has(entry.id)).toBe(false);seen.add(entry.id);}cursor=page.nextCursor??undefined;}while(cursor);
    expect(seen.size).toBe(501);
    await expect(store.history(target,step.id)).rejects.toMatchObject({code:'not_found'});
    await expect(store.history(owner,step.id,'invalid')).rejects.toMatchObject({code:'invalid_input'});
  });
  it('retains the active plan after a draft/title edit and separates actual input changes from lifecycle',async()=>{
    const active=await goal(),goalId=active.snapshot.goals[0]!.id;
    const draft=await store.write(owner,{operationId:randomUUID(),expectedRevision:2,change:{type:'propose_plan',startDate:limaDate(),days:2}});
    await store.write(owner,{operationId:randomUUID(),expectedRevision:3,change:{type:'activate_plan',planId:draft.snapshot.plans[0]!.id}});
    const edited=await store.write(owner,{operationId:randomUUID(),expectedRevision:4,change:{type:'edit_goal',goalId,title:'Corregí un título',description:'',priority:2}});
    expect(edited.snapshot.plans[0]).toMatchObject({state:'active',outdated:false});
    await facts.write(owner,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'available_minutes',value:30},source:{kind:'manual'},authorization:'explicit_request'});
    expect((await store.read(owner)).plans[0]).toMatchObject({state:'active',outdated:true});
  });
  it('retracts a private comment and its value-derived receipts, and allows correcting the step title',async()=>{
    const active=await goal(),step=active.snapshot.goals[0]!.milestones[0]!,operation=randomUUID();
    const progress=await store.write(owner,{operationId:operation,expectedRevision:2,change:{type:'record_progress',milestoneId:step.id,outcome:'progress',note:'Comentario ficticio privado'}});
    const entry=progress.snapshot.goals[0]!.milestones[0]!.entries[0]!;
    await store.write(owner,{operationId:randomUUID(),expectedRevision:3,change:{type:'retract_entry',entryId:entry.id}});
    expect((await pool.query('SELECT note FROM personalization.milestone_entries WHERE user_id=$1 AND entry_id=$2',[owner.userId,entry.id])).rows[0].note).toBeNull();
    expect((await pool.query('SELECT request_digest FROM personalization.journey_operations WHERE user_id=$1 AND operation_id=$2',[owner.userId,operation])).rows[0].request_digest).toBeNull();
    const corrected=await store.write(owner,{operationId:randomUUID(),expectedRevision:4,change:{type:'edit_milestone',milestoneId:step.id,title:'Título corregido'}});
    expect(corrected.snapshot.goals[0]!.milestones[0]!.title).toBe('Título corregido');
  });
  it('preserves real milestone evidence on linking without moving game caps or anonymous wallet history',async()=>{
    const active=await goal(),id=randomUUID();
    await pool.query(`INSERT INTO public.activity_log(id,user_id,activity_id,island,day,energy,credits,counted) VALUES($1,$2,'mensaje','digital',$3,40,40,true)`,[id,owner.userId,limaDate()]);
    await moveAnonymousData(database!.db,owner.userId,target.userId);
    expect((await pool.query('SELECT count(*)::int AS n FROM public.activity_log WHERE user_id=$1',[target.userId])).rows[0].n).toBe(0);
    const evidence=(await pool.query('SELECT * FROM personalization.activity_evidence WHERE user_id=$1 AND evidence_id=$2',[target.userId,id])).rows[0];
    expect(evidence).toMatchObject({activity_id:'mensaje',source_log_id:null});
    expect((await store.read(target)).goals.find(g=>g.id===active.snapshot.goals[0]!.id)!.milestones[0]!.entries[0]!.activityLogId).toBe(id);
  });
  it('keeps completion outside the recent window and rejects reopening until a pending step exists',async()=>{
    const active=await goal(),g=active.snapshot.goals[0]!,step=g.milestones[0]!;
    await pool.query(`INSERT INTO personalization.milestone_entries(user_id,entry_id,milestone_id,kind,outcome,note,created_at)
      SELECT $1,gen_random_uuid(),$2,'self_report',CASE WHEN n=1 THEN 'completed' ELSE 'progress' END,'',
      clock_timestamp()-interval '1 day'+n*interval '1 second' FROM generate_series(1,201) n`,[owner.userId,step.id]);
    await pool.query('SELECT personalization.refresh_goal_completion($1,$2)',[owner.userId,g.id]);
    const saved=await store.read(owner);
    expect(saved.goals[0]!.state).toBe('completed');
    expect(saved.goals[0]!.milestones[0]!.state).toBe('completed');
    expect(saved.goals[0]!.milestones[0]!.entries.every(e=>e.outcome==='progress')).toBe(true);
    await expect(store.write(owner,{operationId:randomUUID(),expectedRevision:2,change:{type:'set_goal_state',goalId:g.id,state:'active'}}))
      .rejects.toMatchObject({code:'completed_steps'});
    const extended=await store.write(owner,{operationId:randomUUID(),expectedRevision:2,
      change:{type:'add_milestone',goalId:g.id,milestone:{title:'Otro paso',activityId:null}}});
    expect(extended.snapshot.goals[0]!.state).toBe('active');
  });
  it('does not retain another activity receipt when all matching steps are already completed',async()=>{
    const active=await goal(),g=active.snapshot.goals[0]!;
    await store.write(owner,{operationId:randomUUID(),expectedRevision:2,change:{type:'add_milestone',goalId:g.id,milestone:{title:'Paso externo',activityId:null}}});
    for(let i=0;i<2;i++)await pool.query(`INSERT INTO public.activity_log(user_id,activity_id,island,day,energy,credits,counted)
      VALUES($1,'mensaje','digital',$2,0,0,false)`,[owner.userId,limaDate()]);
    expect((await store.read(owner)).goals[0]!.state).toBe('active');
    expect((await pool.query('SELECT count(*)::int AS n FROM personalization.activity_evidence WHERE user_id=$1',[owner.userId])).rows[0].n).toBe(1);
  });
  it('keeps a plan fresh for draft goals, unrelated facts and no-ops, but rejects activation after relevant changes',async()=>{
    await goal();
    let revision=2;
    const write=(change:unknown)=>store.write(owner,{operationId:randomUUID(),expectedRevision:revision++,change});
    const proposed=await write({type:'propose_plan',startDate:limaDate(),days:2}),planId=proposed.snapshot.plans[0]!.id;
    await write({type:'create_goal',goal:{title:'Borrador ajeno al plan',milestones:[{title:'Pensarlo',activityId:null}]}});
    await write({type:'set_goal_state',goalId:proposed.snapshot.goals[0]!.id,state:'active'});
    await facts.write(owner,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'communication_preference',value:'text'},source:{kind:'manual'},authorization:'explicit_request'});
    expect((await store.read(owner)).plans[0]!.outdated).toBe(false);
    await facts.write(owner,{operationId:randomUUID(),expectedRevision:1,fact:{kind:'available_minutes',value:5},source:{kind:'manual'},authorization:'explicit_request'});
    await expect(write({type:'activate_plan',planId})).rejects.toMatchObject({code:'stale_plan'});
    expect((await store.read(owner)).plans[0]).toMatchObject({state:'draft',outdated:true});
  });
});
