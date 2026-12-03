import { randomUUID } from 'node:crypto';
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { agentTestDatabase } from './agent-test-db.js';
import { PersonalFactStore } from '../src/personalization/fact-store.js';
import { JourneyStore } from '../src/personalization/journey-store.js';
import { markPersonalContext } from '../src/personalization/context-privacy.js';
import { inAgentTransaction } from '../src/agent-runtime/postgres/transaction.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { AgentActivityStore } from '../src/agent-runtime/postgres/activity.js';
import { AgentTrace } from '../src/agent-runtime/postgres/trace.js';
import { moveAnonymousData } from '../src/me/link-account.js';
import { AgentViewActions } from '../src/agent-runtime/postgres/view-actions.js';

const database=agentTestDatabase(),owner={userId:'privacy-one',sessionId:'privacy-session-one'},other={userId:'privacy-two',sessionId:'privacy-session-two'};
describe.runIf(database)('personal context retirement without a provider',()=>{
  const pool=database?.pool!,facts=new PersonalFactStore(pool),journey=new JourneyStore(pool),conversation=new AgentConversationStore(pool),activity=new AgentActivityStore(pool);
  beforeAll(async()=>{await database!.migrate();for(const p of[owner,other])await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[p.userId,p.userId+'@example.invalid']);});
  beforeEach(async()=>{
    await pool.query('TRUNCATE personalization.person_state,personalization.personal_facts,personalization.personal_operations,personalization.journey_state,agent_runtime.conversations CASCADE');
    for(const p of[owner,other])await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[p.sessionId,p.userId]);
  });
  afterAll(async()=>{await pool.end();});
  const exposure=(person=owner)=>inAgentTransaction(pool,person,c=>markPersonalContext(c,person.userId));
  async function seed(person=owner){
    const turn=await conversation.begin(person,{clientTurnId:randomUUID(),text:'Declaración ficticia reservada',surface:'app'});
    await conversation.writeAssistant(person,turn,'Respuesta ficticia reservada',false);
    await pool.query(`INSERT INTO agent_runtime.checkpoints(user_id,conversation_id,context_epoch,summary) VALUES($1,$2,$3,'Resumen ficticio reservado')`,[person.userId,turn.conversationId,turn.contextEpoch]);
    await pool.query(`INSERT INTO agent_runtime.memories(user_id,context_epoch,source_turn_id,quote,occurred_at) VALUES($1,$2,$3,'Recuerdo ficticio reservado',clock_timestamp())`,[person.userId,turn.contextEpoch,turn.id]);
    const call={id:'private-call',name:'ficha_consultar',input:{alias:'alergia-1'}};
    const id=await activity.admit(person,turn,0,1,call);await activity.complete(person,turn,id,{call,result:'Dato ficticio reservado',activityId:id});
    const trace=new AgentTrace(pool,person,turn);trace.record('tool.result',{result:'Traza ficticia reservada'});await trace.flush();
    await exposure(person);return {turn,trace};
  }
  it('removes derived copies, fences late producers and starts future context fresh while preserving another person',async()=>{
    const saved=await facts.write(owner,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'allergy',value:{name:'Alergia ficticia'}},source:{kind:'manual'},authorization:'explicit_request'});
    const {turn,trace}=await seed();await seed(other);
    await facts.remove(owner,{operationId:randomUUID(),expectedRevision:1,factId:saved.snapshot.facts[0]!.id});
    await expect(conversation.fence(owner,turn)).rejects.toMatchObject({code:'lease_lost'});
    await expect(conversation.writeAssistant(owner,turn,'Productor antiguo ficticio',true)).rejects.toMatchObject({code:'lease_lost'});
    trace.record('tool.result',{result:'Traza tardía ficticia'});await trace.flush();
    const current=await conversation.context(owner);
    expect(current.root.contextEpoch).toBe(turn.contextEpoch+1);expect(current.memories).toEqual([]);expect(current.checkpoint.summary).toBeNull();
    expect(JSON.stringify(current)).not.toContain('reservad');
    for(const table of ['memories','checkpoints','tool_calls','trace_payloads'])
      expect((await pool.query(`SELECT count(*)::int AS n FROM agent_runtime.${table} WHERE user_id=$1`,[owner.userId])).rows[0].n).toBe(0);
    expect((await pool.query(`SELECT role FROM agent_runtime.messages WHERE user_id=$1`,[owner.userId])).rows).toEqual([{role:'user'}]);
    expect(JSON.stringify(await conversation.context(other))).toContain('reservad');
    expect((await facts.write(owner,{operationId:randomUUID(),expectedRevision:2,fact:{kind:'allergy',value:{name:'Dato nuevo ficticio'}},source:{kind:'manual'},authorization:'explicit_request'})).applied).toBe(true);
  });
  it('retires an exposed note correction, but leaves unexposed conversations alone',async()=>{
    let saved=await journey.write(owner,{operationId:randomUUID(),expectedRevision:0,change:{type:'save_note',title:'Nota ficticia',body:'Primera versión'}});
    const {turn}=await seed();
    saved=await journey.write(owner,{operationId:randomUUID(),expectedRevision:1,change:{type:'save_note',noteId:saved.snapshot.notes[0]!.id,title:'Nota corregida',body:'Contenido actual'}});
    expect((await conversation.context(owner)).root.contextEpoch).toBe(turn.contextEpoch+1);
    await journey.write(owner,{operationId:randomUUID(),expectedRevision:2,change:{type:'delete_note',noteId:saved.snapshot.notes[0]!.id}});
    expect((await conversation.context(owner)).root.contextEpoch).toBe(turn.contextEpoch+1);
  });
  it('carries the exposure fence through anonymous linking without reviving a retired scope',async()=>{
    await pool.query('UPDATE public."user" SET is_anonymous=(id=$1) WHERE id=ANY($2::text[])',[owner.userId,[owner.userId,other.userId]]);
    await facts.write(owner,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'allergy',value:{name:'Dato fuente ficticio'}},source:{kind:'manual'},authorization:'explicit_request'});
    const {turn}=await seed();
    await new AgentViewActions(pool).request(owner,turn,'open-before-link',{kind:'notebook',page:'facts'});
    await moveAnonymousData(database!.db,owner.userId,other.userId);
    expect((await pool.query('SELECT count(*)::int AS n FROM agent_runtime.view_actions WHERE user_id=ANY($1::text[])',[[owner.userId,other.userId]])).rows[0].n).toBe(0);
    const current=await conversation.context(other),fact=(await facts.read(other)).facts[0]!;
    await facts.remove(other,{operationId:randomUUID(),expectedRevision:(await facts.read(other)).revision,factId:fact.id});
    expect((await conversation.context(other)).root.contextEpoch).toBe(current.root.contextEpoch+1);
    expect(JSON.stringify(await conversation.context(other))).not.toContain('reservad');
  });
  it('retires derived scope when an older image clears a fact without calling the new TypeScript helper',async()=>{
    const saved=await facts.write(owner,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'allergy',value:{name:'Dato ficticio anterior'}},source:{kind:'manual'},authorization:'explicit_request'});
    const {turn}=await seed();
    await pool.query('UPDATE personalization.personal_facts SET value=NULL,deleted=true,source_turn_id=NULL WHERE user_id=$1 AND fact_id=$2',[owner.userId,saved.snapshot.facts[0]!.id]);
    expect((await conversation.context(owner)).root.contextEpoch).toBe(turn.contextEpoch+1);
    expect(JSON.stringify(await conversation.context(owner))).not.toContain('reservad');
  });
  it('removes focused view targets on retirement and enforces the actual application-role owner guard',async()=>{
    await facts.write(owner,{operationId:randomUUID(),expectedRevision:0,fact:{kind:'allergy',value:{name:'Dato reservado'}},source:{kind:'manual'},authorization:'explicit_request'});
    const {turn}=await seed();
    await new AgentViewActions(pool).request(owner,turn,'private-focus',{kind:'notebook',page:'facts',focusAlias:'alergia-1'});
    await expect(inAgentTransaction(pool,owner,c=>c.query('SELECT personalization.retire_context($1)',[other.userId]))).rejects.toMatchObject({code:'42501'});
    await inAgentTransaction(pool,owner,c=>c.query('SELECT personalization.retire_context($1)',[owner.userId]));
    expect((await conversation.context(owner)).root.contextEpoch).toBe(turn.contextEpoch+1);
    expect((await pool.query('SELECT count(*)::int AS n FROM agent_runtime.view_actions WHERE user_id=$1',[owner.userId])).rows[0].n).toBe(0);
  });
});
