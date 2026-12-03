import { randomUUID } from 'node:crypto';
import { afterAll,beforeAll,beforeEach,describe,expect,it,vi } from 'vitest';
import { HOME_GREETING,type AgentEvent } from '@mundoazul/shared';
import { sameDeclaredFact } from '../src/personalization/agent-intent.js';
import { AgentPersonalDomain } from '../src/personalization/agent-domain.js';
import { welcomeGuide,welcomeQuestions } from '../src/personalization/welcome.js';
import { privateConversation } from '../src/agent-runtime/postgres/ops-privacy.js';
import { AgentConversationEngine } from '../src/agent-runtime/engine/conversation-engine.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { AgentActivityStore } from '../src/agent-runtime/postgres/activity.js';
import { AgentAttemptStore } from '../src/agent-runtime/postgres/attempts.js';
import { AgentJobStore } from '../src/agent-runtime/postgres/jobs.js';
import { AgentMemoryStore } from '../src/agent-runtime/postgres/memory.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { AgentViewActions } from '../src/agent-runtime/postgres/view-actions.js';
import { runtimeCredentials,runtimeDefaults,INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { loadEnv } from '../src/env.js';
import { agentTestDatabase } from './agent-test-db.js';
import { AgentOpsReader } from '../src/agent-runtime/postgres/ops-reader.js';
import { AgentTrace } from '../src/agent-runtime/postgres/trace.js';

describe('qué guardar lo decide el personaje',()=>{
  it('solo compara un dato nuevo con los anotados para no duplicarlo',()=>{
    expect(sameDeclaredFact({kind:'allergy',value:{name:'Penicilina'}},{kind:'allergy',value:{name:'penicilina'}})).toBe(true);
    expect(sameDeclaredFact({kind:'allergy',value:{name:'Penicilina'}},{kind:'allergy',value:{name:'Polen'}})).toBe(false);
    expect(sameDeclaredFact({kind:'available_minutes',value:30},{kind:'available_minutes',value:30})).toBe(true);
  });
});
describe('bienvenida del primer día',()=>{
  it('pregunta poco, de a una, sin insistir, y no pregunta lo ya anotado',()=>{
    expect(welcomeQuestions(new Set())).toHaveLength(4);
    const asked=welcomeQuestions(new Set(['allergy','mobility']));
    expect(asked.join(' ')).not.toMatch(/alergia|caminar/);
    expect(asked.join(' ')).toMatch(/medicina.*anotas en su ficha/);
    const guide=welcomeGuide(new Set());
    expect(guide).toMatch(/una sola de estas preguntas por turno/);
    expect(guide).toMatch(/no vuelvas a esa pregunta/);
  });
});
const database=agentTestDatabase(),person={userId:'personal-agent-one',sessionId:'personal-agent-session'},foreign={userId:'personal-agent-two',sessionId:'personal-agent-foreign'};
const env=loadEnv({NODE_ENV:'test',DATABASE_URL:'test-only',BETTER_AUTH_URL:'http://localhost:3100',BETTER_AUTH_SECRET:'x'.repeat(32),ANTHROPIC_API_KEY:'synthetic-unused'});
describe.runIf(database)('canonical personal tools with PostgreSQL and a fake model',()=>{
  const pool=database?.pool!,domain=new AgentPersonalDomain(pool),conversations=new AgentConversationStore(pool),views=new AgentViewActions(pool);
  const runtime=new AgentRuntimeStore(pool,runtimeCredentials(env),INSTALLED_AGENT_TOOLS);
  let engine:AgentConversationEngine|undefined;
  beforeAll(async()=>{await database!.migrate();await runtime.seed(runtimeDefaults(env));for(const p of[person,foreign])await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[p.userId,p.userId+'@example.invalid']);});
  beforeEach(async()=>{
    await pool.query('TRUNCATE personalization.person_state,personalization.personal_facts,personalization.personal_operations,personalization.journey_state,agent_runtime.conversations CASCADE');
    for(const p of[person,foreign])await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[p.sessionId,p.userId]);
  });
  afterAll(async()=>{await engine?.close();await pool.end();});
  const begin=(text:string)=>conversations.begin(person,{clientTurnId:randomUUID(),surface:'app',text});
  it('saves what the avatar decides once per call, without duplicates, only during the active turn',async()=>{
    const turn=await begin('Anota que soy alérgico a Penicilina.');
    const fact={kind:'allergy' as const,value:{name:'Penicilina'}};
    expect(await domain.addFact(person,turn,'fact-call',fact)).toContain('Anoté alergia-1: Penicilina');
    expect(await domain.addFact(person,turn,'fact-call',fact)).toContain('ya fue atendido');
    expect((await pool.query('SELECT count(*)::int AS n FROM personalization.personal_facts WHERE user_id=$1',[person.userId])).rows[0].n).toBe(1);
    const repeated=await begin('Anota que soy alérgico a Penicilina.');
    expect(await domain.addFact(person,repeated,'fact-again',fact)).toContain('ya está anotado');
    expect((await pool.query('SELECT count(*)::int AS n FROM personalization.personal_facts WHERE user_id=$1',[person.userId])).rows[0].n).toBe(1);
    expect(await domain.read(person,repeated,'facts')).toContain('Penicilina');
    expect(await domain.read(foreign,await conversations.begin(foreign,{clientTurnId:randomUUID(),text:'Mi ficha',surface:'app'}),'facts')).not.toContain('Penicilina');
    // Sin reglas de frase: el personaje decide con la conversación.
    const other=await begin('Y al polen también.');
    expect(await domain.addFact(person,other,'pollen',{kind:'allergy',value:{name:'Polen'}})).toContain('Anoté alergia-2: Polen');
    await expect(domain.addFact(person,turn,'stale',fact)).rejects.toMatchObject({code:'lease_lost'});
  });
  it('welcomes on the first day and saves the answers the avatar decides to note',async()=>{
    await pool.query('DELETE FROM agent_runtime.home_arrivals WHERE user_id=$1',[person.userId]);
    await pool.query('DELETE FROM public.profiles WHERE user_id=$1',[person.userId]);
    expect(await domain.welcome(person)).toBe('');
    const greeting=await begin('Hola');
    await pool.query(`INSERT INTO agent_runtime.home_arrivals(user_id,session_id,context_epoch,generation,lease_until,started_at,presented_at)
      VALUES($1,$2,$3,0,clock_timestamp(),clock_timestamp(),clock_timestamp())`,[person.userId,person.sessionId,greeting.contextEpoch]);
    // Sin el saludo de bienvenida en el contexto vigente no hay guía.
    expect(await domain.welcome(person)).toBe('');
    await pool.query(`INSERT INTO agent_runtime.context_events(user_id,conversation_id,context_epoch,source_key,provenance,content)
      VALUES($1,$2,$3,'home-arrival:x:presented','server_event',$4)`,[person.userId,greeting.conversationId,greeting.contextEpoch,
      `Al llegar a Mi casa la app mostró el saludo del personaje: «${HOME_GREETING}».`]);
    expect(await domain.welcome(person)).toMatch(/alergia.*medicina.*caminar/);
    const named=await begin('Rosa María.');
    expect(await domain.saveName(person,named,'Rosa María')).toContain('le dices Rosa María');
    expect((await pool.query('SELECT nickname FROM public.profiles WHERE user_id=$1',[person.userId])).rows[0].nickname).toBe('Rosa María');
    // Otro nombre después también se guarda: lo decide el personaje.
    expect(await domain.saveName(person,await begin('Mejor dime Rosita.'),'Rosita')).toContain('le dices Rosita');
    const fact={kind:'allergy' as const,value:{name:'Penicilina'}};
    expect(await domain.addFact(person,await begin('A la penicilina.'),'offered',fact)).toContain('Anoté alergia-');
    expect((await pool.query(`SELECT consent_mode FROM personalization.personal_facts WHERE user_id=$1 AND NOT deleted`,[person.userId])).rows).toEqual([{consent_mode:'confirmed_proposal'}]);
    expect(await domain.welcome(person)).not.toMatch(/alergia/);
    // La conversación de bienvenida queda privada en Ops aunque no se use ninguna herramienta.
    const client=await pool.connect();
    try{expect(await privateConversation(client,person.userId)).toBe(true);}finally{client.release();}
  });
  it('returns the created note alias and accepts the version label displayed to the person',async()=>{
    const note=await begin('Anota: llamar a mi hermana mañana.');
    expect(await domain.change(person,note,'note',{kind:'note',body:'llamar a mi hermana mañana'})).toContain('nota-1: llamar a mi hermana mañana');
    const plan=await begin('Propón un plan.');
    await domain.change(person,plan,'plan',{kind:'plan',days:1});
    const accept=await begin('Actívame la versión uno.');
    expect(await domain.change(person,accept,'activate',{kind:'activate_plan',alias:'plan-1'})).toContain('activación elegida');
  });
  it('keeps goals and plans in draft, distinguishes self-report and does not create activity rewards',async()=>{
    const turn=await begin('Quiero aprender a escribir mensajes; propón un plan.');
    expect(await domain.change(person,turn,'goal',{kind:'goal',title:'Escribir mensajes',steps:['Elegir a quién escribir']})).toContain('borrador');
    expect(await domain.change(person,turn,'plan',{kind:'plan',days:2})).toContain('borrador');
    const state=(await pool.query('SELECT alias,state FROM personalization.personal_goals WHERE user_id=$1',[person.userId])).rows[0];expect(state.state).toBe('draft');
    const reported=await begin('Terminé Elegir a quién escribir.');
    expect(await domain.change(person,reported,'progress',{kind:'progress',goal:state.alias,step:1,outcome:'completed'})).toContain('autoinforme');
    expect((await pool.query('SELECT count(*)::int AS n FROM public.activity_log WHERE user_id=$1',[person.userId])).rows[0].n).toBe(0);
    expect((await pool.query('SELECT kind FROM personalization.milestone_entries WHERE user_id=$1',[person.userId])).rows[0].kind).toBe('self_report');
  });
  it('journals a personal tool before the next model step and emits a request rather than a rendered claim',async()=>{
    const requests:unknown[]=[],step=vi.fn(async(input:import('../src/agent-runtime/engine/model.js').StepRequest,_signal:AbortSignal,delta:(text:string)=>Promise<void>)=>{
      requests.push(input);
      if(!input.exchanges.length)return {usage:{},toolCalls:[{id:'record-fact',name:'anotar_dato',input:{fact:{kind:'allergy',value:{name:'Penicilina'}}}}]};
      if(input.exchanges.length===1){expect(input.exchanges[0]!.result).toContain('Anoté');return {usage:{},toolCalls:[{id:'open-ficha',name:'abrir_cuaderno',input:{page:'facts',alias:'alergia-1'}}]};}
      await delta('Anoté el dato y solicité abrir tu ficha.');return {usage:{},toolCalls:[]};
    });
    engine=new AgentConversationEngine({pool,conversations,runtime,activity:new AgentActivityStore(pool),attempts:new AgentAttemptStore(pool),memory:new AgentMemoryStore(pool),jobs:new AgentJobStore(pool),
      runner:{wake:vi.fn(),cancel:vi.fn()},models:{create:()=>({provider:'fake',model:'fake',step,maxOutputTokens:1024,contextWindowTokens:147456,maxContextTokens:147456})},personal:domain},async()=>'',vi.fn());
    const events:AgentEvent[]=[];
    for await(const event of engine.stream(person,{clientTurnId:randomUUID(),text:'Anota que soy alérgico a Penicilina y abre mi ficha.',surface:'app',clientCapabilities:{notebookViews:1}},new AbortController().signal))events.push(event);
    expect(step).toHaveBeenCalledTimes(3);expect(events.at(-1)).toEqual({type:'done'});
    const action=events.find(e=>e.type==='action');expect(action).toMatchObject({target:{kind:'notebook',page:'facts',focusAlias:'alergia-1'}});
    if(action?.type!=='action')throw Error('missing action');
    expect((await pool.query('SELECT state FROM agent_runtime.view_actions WHERE user_id=$1',[person.userId])).rows).toEqual([{state:'requested'}]);
    const receipt={state:'rendered' as const,target:action.target,viewRevision:1};
    await conversations.recordPlayback(person,events.find(e=>e.type==='turn')!.turnId,{heardMs:0,interrupted:false,notPlayed:true});
    await views.receipt(person,action.id,receipt);await views.receipt(person,action.id,receipt);
    // Mostrada: basta el resultado de abrir_cuaderno; solo una falla deja aviso.
    expect((await pool.query(`SELECT 1 FROM agent_runtime.context_events WHERE user_id=$1 AND source_key=$2`,[person.userId,`view:${action.id}`])).rows).toHaveLength(0);
    expect((await pool.query('SELECT state FROM agent_runtime.view_actions WHERE user_id=$1',[person.userId])).rows).toEqual([{state:'rendered'}]);
    await expect(views.receipt(foreign,action.id,receipt)).rejects.toMatchObject({code:'not_found'});
    await conversations.begin(person,{clientTurnId:randomUUID(),text:'Otra petición',surface:'app'});
    await expect(views.receipt(person,action.id,receipt)).rejects.toMatchObject({code:'lease_lost'});
    expect(requests).toHaveLength(3);await engine.close();engine=undefined;
    await pool.query(`INSERT INTO agent_runtime.ops_operators(user_id,role) VALUES($1,'viewer') ON CONFLICT(user_id) DO NOTHING`,[person.userId]);
    const ops = new AgentOpsReader(pool);
    for (const detail of [await ops.contact(person,person.userId),await ops.turn(person,person.userId,events.find(e=>e.type==='turn')!.turnId),await ops.memory(person,person.userId)]) {
      expect(JSON.stringify(detail)).not.toContain('Penicilina');
    }
  });
  it('offers no personal tools or new notebook actions to an earlier APK',async()=>{
    const step=vi.fn(async(input:import('../src/agent-runtime/engine/model.js').StepRequest,_signal:AbortSignal,delta:(text:string)=>Promise<void>)=>{
      expect(input.tools.some(t=>['abrir_cuaderno','consultar_cuaderno','anotar_dato'].includes(t.name))).toBe(false);
      await delta('Puedes abrir tu ficha desde el cuaderno.');
      return {usage:{},toolCalls:[]};
    });
    engine=new AgentConversationEngine({pool,conversations,runtime,activity:new AgentActivityStore(pool),attempts:new AgentAttemptStore(pool),memory:new AgentMemoryStore(pool),jobs:new AgentJobStore(pool),
      runner:{wake:vi.fn(),cancel:vi.fn()},models:{create:()=>({provider:'fake',model:'fake',step,maxOutputTokens:1024,contextWindowTokens:147456,maxContextTokens:147456})},personal:domain},async()=>'',vi.fn());
    for await(const _ of engine.stream(person,{clientTurnId:randomUUID(),text:'Abre mi ficha',surface:'app'},new AbortController().signal)){}
    expect(step).toHaveBeenCalledOnce();await engine.close();engine=undefined;
  });
  it('hides private background results, tool details and older trace payloads from default Ops',async()=>{
    const turn=await begin('Anota que soy alérgico a Penicilina.'),activity=new AgentActivityStore(pool),jobs=new AgentJobStore(pool);
    const call={id:'private-fact',name:'anotar_dato',input:{fact:{kind:'allergy',value:{name:'Penicilina'}}}};
    const activityId=await activity.admit(person,turn,0,1,call);
    const result=await domain.addFact(person,turn,call.id,{kind:'allergy',value:{name:'Penicilina'}});
    await activity.complete(person,turn,activityId,{call,result,activityId});
    const trace=new AgentTrace(pool,person,turn);trace.record('older.trace',{text:'Penicilina'});await trace.flush();
    await jobs.enqueue(person,turn,await runtime.readForTurn(person),'prepare-private','Penicilina','Explicación sobre Penicilina');
    const claim=await jobs.claim(randomUUID());expect(claim).not.toBeNull();
    await jobs.complete(claim!,{result:'Explicación privada sobre Penicilina.'});
    await pool.query(`INSERT INTO agent_runtime.ops_operators(user_id,role) VALUES($1,'viewer') ON CONFLICT(user_id) DO NOTHING`,[person.userId]);
    const event=(await pool.query('SELECT id FROM agent_runtime.trace_events WHERE user_id=$1 AND turn_id=$2 LIMIT 1',[person.userId,turn.id])).rows[0];
    const ops=new AgentOpsReader(pool);
    for(const detail of[await ops.background(person,person.userId),await ops.activity(person,person.userId,activityId),await ops.trace(person,person.userId,event.id)]){
      expect(JSON.stringify(detail)).not.toContain('Penicilina');
    }
    const bg=await ops.background(person,person.userId);
    expect(bg.events).toHaveLength(1);expect(bg.events[0]?.fact).toBe('[Contenido privado]');
  });
});
