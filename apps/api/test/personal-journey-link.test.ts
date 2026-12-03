import { randomUUID } from 'node:crypto';
import { beforeAll,beforeEach,afterAll,describe,expect,it } from 'vitest';
import { JourneyStore } from '../src/personalization/journey-store.js';
import { JuegoService } from '../src/juego/juego.service.js';
import { agentTestDatabase } from './agent-test-db.js';

const database=agentTestDatabase(),from={userId:'journey-link-from',sessionId:'journey-link-from-session'},to={userId:'journey-link-to',sessionId:'journey-link-to-session'};
describe.runIf(database)('journey atomic anonymous account linking',()=>{
  const pool=database?.pool!,store=new JourneyStore(pool),game=new JuegoService(database?.db!);
  beforeAll(async()=>{await database!.migrate();});
  beforeEach(async()=>{
    await pool.query('DELETE FROM public."user" WHERE id=ANY($1)',[[from.userId,to.userId]]);
    for(const [owner,anonymous]of[[from,true],[to,false]]as const){
      await pool.query('INSERT INTO public."user"(id,name,email,is_anonymous) VALUES($1,$1,$2,$3)',[owner.userId,`${owner.userId}@example.invalid`,anonymous]);
      await pool.query("INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')",[owner.sessionId,owner.userId]);
    }
  });
  afterAll(async()=>{await pool.end();});
  const goal=(title:string)=>({type:'create_goal',goal:{title,description:'',priority:1,milestones:[{title:'Práctica ficticia',activityId:'mensaje'}]}});
  const change=async(owner:typeof from,value:unknown)=>store.write(owner,{operationId:randomUUID(),expectedRevision:(await store.read(owner)).revision,change:value});
  it('preserves both owners goals, notes, evidence and historical assessments after source deletion',async()=>{
    const source=await change(from,goal('Origen ficticio'));await change(to,goal('Destino ficticio'));
    await change(from,{type:'set_goal_state',goalId:source.snapshot.goals[0]!.id,state:'active'});
    await change(from,{type:'save_note',title:'Nota origen',body:'Texto origen'});await change(to,{type:'save_note',title:'Nota destino',body:'Texto destino'});
    const logId=randomUUID();await pool.query(`INSERT INTO public.activity_log(id,user_id,activity_id,island,day,energy,credits,counted)
      VALUES($1,$2,'mensaje','digital','2026-10-30',0,0,false)`,[logId,from.userId]);
    await game.saveAssessment(from.userId,{answers:{videollamada:'aun'},interests:[],music:[],goals:[],operationId:randomUUID()},from.sessionId);
    await pool.query('SELECT agent_runtime.link_persons($1,$2)',[from.userId,to.userId]);
    await pool.query('DELETE FROM public."user" WHERE id=$1',[from.userId]);
    const result=await store.read(to);
    expect(result.goals.map(g=>g.title).sort()).toEqual(['Destino ficticio','Origen ficticio']);
    expect(new Set(result.goals.map(g=>g.alias)).size).toBe(2);
    expect(result.notes.map(n=>n.body).sort()).toEqual(['Texto destino','Texto origen']);
    expect(result.assessments).toHaveLength(1);
    expect(result.goals.find(g=>g.id===source.snapshot.goals[0]!.id)!.milestones[0]!.entries[0]).toMatchObject({kind:'activity_record',activityLogId:logId});
    expect((await pool.query('SELECT user_id,source_log_id FROM personalization.activity_evidence WHERE evidence_id=$1',[logId])).rows[0]).toEqual({user_id:to.userId,source_log_id:null});
    expect((await pool.query('SELECT count(*)::int AS n FROM public.activity_log WHERE user_id=$1',[to.userId])).rows[0].n).toBe(0);
  });
  const fill=async(owner:typeof from,count:number)=>{
    await pool.query('INSERT INTO personalization.journey_state(user_id,alias_sequence) VALUES($1,$2)',[owner.userId,count]);
    await pool.query(`WITH added AS(INSERT INTO personalization.personal_goals(user_id,goal_id,alias,title,description,priority,state)
      SELECT $1,gen_random_uuid(),'objetivo-'||i,'Objetivo ficticio '||i,'',1,'draft' FROM generate_series(1,$2::int)i RETURNING goal_id)
      INSERT INTO personalization.goal_milestones(user_id,milestone_id,goal_id,position,title) SELECT $1,gen_random_uuid(),goal_id,0,'Paso ficticio' FROM added`,[owner.userId,count]);
  };
  it('accepts the 64+64 boundary without dropping goals',async()=>{
    await fill(from,64);await fill(to,64);await pool.query('SELECT agent_runtime.link_persons($1,$2)',[from.userId,to.userId]);
    expect((await store.read(to)).goals).toHaveLength(128);
  });
  it('rolls back the entire merge at 129 and keeps the original accounts and aliases intact',async()=>{
    await fill(from,65);await fill(to,64);
    await expect(pool.query('SELECT agent_runtime.link_persons($1,$2)',[from.userId,to.userId])).rejects.toThrow('personal_merge_limit');
    expect((await store.read(from)).goals).toHaveLength(65);expect((await store.read(to)).goals).toHaveLength(64);
    expect((await store.read(from)).goals.some(g=>g.alias==='objetivo-1')).toBe(true);
  });
});
