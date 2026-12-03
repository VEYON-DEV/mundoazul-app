import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterAll,beforeAll,beforeEach,describe,expect,it,vi } from 'vitest';
import { screenObservationSchema,type AgentEvent,type ScreenHint,type ScreenObservation } from '@mundoazul/shared';
import { AgentScreenHints,AgentScreenScope } from '../src/agent-runtime/engine/screen-guidance.js';
import { AgentConversationEngine } from '../src/agent-runtime/engine/conversation-engine.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { AgentActivityStore } from '../src/agent-runtime/postgres/activity.js';
import { AgentAttemptStore } from '../src/agent-runtime/postgres/attempts.js';
import { AgentJobStore } from '../src/agent-runtime/postgres/jobs.js';
import { AgentMemoryStore } from '../src/agent-runtime/postgres/memory.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { runtimeCredentials,runtimeDefaults,INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { loadEnv } from '../src/env.js';
import type { AgentTurn } from '../src/agent-runtime/conversation/ports.js';
import { agentTestDatabase } from './agent-test-db.js';

const person={userId:'screen-one',sessionId:'screen-session'},other={userId:'screen-other',sessionId:'screen-other-session'};
function observation():ScreenObservation{return {id:randomUUID(),revision:3,packageName:'example.app',windowId:7,displayId:0,
  window:{left:0,top:80,right:1080,bottom:2320},geometry:{widthPx:1080,heightPx:2400,rotation:0,densityDpi:420,bars:[{left:0,top:0,right:1080,bottom:80}],keyboard:null,cutout:[]},
  capturedAt:new Date().toISOString(),validForMs:15000,nodes:[{alias:'elemento-1',label:'Etiqueta privada ficticia',role:'Button',clickable:true,editable:false,bounds:{left:840,top:2050,right:1040,bottom:2250}}]};}
const fakeTurn=()=>({id:randomUUID(),userId:person.userId,sessionId:person.sessionId,conversationId:randomUUID(),contextEpoch:1,generation:1,sourceCursor:1,status:'active',created:true,occurredAt:new Date().toISOString(),interruptedTurnId:null,ephemeralScreen:true} as const);
describe('ephemeral screen scope',()=>{
  it('rejects unredacted editable text, duplicate node aliases and coordinates outside the current window',()=>{
    const seen=observation();expect(screenObservationSchema.safeParse(seen).success).toBe(true);
    expect(screenObservationSchema.safeParse({...seen,nodes:[{...seen.nodes[0],editable:true}]}).success).toBe(false);
    expect(screenObservationSchema.safeParse({...seen,nodes:[seen.nodes[0],seen.nodes[0]]}).success).toBe(false);
    expect(screenObservationSchema.safeParse({...seen,nodes:[{...seen.nodes[0],bounds:{left:0,top:0,right:30,bottom:30}}]}).success).toBe(false);
  });
  it('binds an accepted signal to the owner, current observation and actual turn, without treating it as completion',async()=>{
    const seen=observation(),turn=fakeTurn(),fence=vi.fn(async()=>{}),hints=new AgentScreenHints({fence}),sent:ScreenHint[]=[];
    const scope=new AgentScreenScope(seen,person,turn,hints,hint=>{sent.push(hint);});
    const tool=scope.tool(),result=tool.execute({id:'point',name:'screen_point',input:{alias:'elemento-1'}},new AbortController().signal);
    expect(sent).toHaveLength(1);const hint=sent[0]!;
    await expect(hints.receipt(other,hint.id,{observationId:seen.id,revision:3,accepted:true})).rejects.toMatchObject({code:'not_found'});
    await expect(hints.receipt(person,hint.id,{observationId:randomUUID(),revision:3,accepted:true})).rejects.toMatchObject({code:'lease_lost'});
    await hints.receipt(person,hint.id,{observationId:seen.id,revision:3,accepted:true});
    expect(await result).toContain('No confirma');expect(fence).toHaveBeenCalledWith(person,turn);
    expect(JSON.stringify(sent)).not.toContain('Etiqueta privada');
    expect(await tool.execute({id:'outside',name:'screen_point',input:{rect:{left:1100,top:2000,right:1200,bottom:2200}}},new AbortController().signal)).toContain('No ejecuté');
    expect(sent).toHaveLength(1);
  });
  it('offers a closed alias-only object and omits private geometry and identity from model instructions',()=>{
    const seen=observation(),scope=new AgentScreenScope(seen,person,fakeTurn(),new AgentScreenHints({fence:async()=>{}}),()=>{});
    expect(scope.tool().declaration.parameters).toMatchObject({type:'object',additionalProperties:false,required:['alias']});
    expect(JSON.stringify(scope.tool().declaration.parameters)).not.toContain('anyOf');
    expect(scope.instructions()).toContain('elemento-1');expect(scope.instructions()).toContain('Etiqueta privada ficticia');
    for(const internal of [seen.id,'revision','packageName','windowId','bounds','densityDpi','capturedAt'])expect(scope.instructions()).not.toContain(internal);
    expect(scope.instructions(false)).not.toContain('screen_point');
  });
  it('does not emit a hint for an expired observation',async()=>{
    const seen={...observation(),capturedAt:new Date(Date.now()-30000).toISOString()},emit=vi.fn();
    const scope=new AgentScreenScope(seen,person,fakeTurn(),new AgentScreenHints({fence:async()=>{}}),emit);
    expect(scope.instructions()).not.toContain('Etiqueta privada');
    expect(await scope.tool().execute({id:'expired',name:'screen_point',input:{alias:'elemento-1'}},new AbortController().signal)).toContain('venció');expect(emit).not.toHaveBeenCalled();
  });
});

const database=agentTestDatabase();
const env=loadEnv({NODE_ENV:'test',DATABASE_URL:'test-only',BETTER_AUTH_URL:'http://localhost:3100',BETTER_AUTH_SECRET:'x'.repeat(32),ANTHROPIC_API_KEY:'synthetic-unused'});
describe.runIf(database)('screen-derived output never becomes persistent agent history',()=>{
  const pool=database?.pool!,conversations=new AgentConversationStore(pool),activity=new AgentActivityStore(pool);
  const runtime=new AgentRuntimeStore(pool,runtimeCredentials(env),INSTALLED_AGENT_TOOLS);
  let engine:AgentConversationEngine;
  beforeAll(async()=>{await database!.migrate();await runtime.seed(runtimeDefaults(env));await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[person.userId,'screen@example.invalid']);});
  beforeEach(async()=>{
    await pool.query('TRUNCATE agent_runtime.conversations CASCADE');
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[person.sessionId,person.userId]);
  });
  afterAll(async()=>{await engine?.close();await pool.end();});
  it('sends a real current screenshot to the model, points by pixels outside WhatsApp, and persists no image or derived answer',async()=>{
    const seen:ScreenObservation={...observation(),packageName:'com.android.settings',appName:'Ajustes',window:{left:0,top:0,right:1080,bottom:2400},
      nodes:[],validForMs:30000,image:{mediaType:'image/jpeg',width:108,height:240,data:readFileSync(new URL('./fixtures/screen-vision.jpg',import.meta.url)).toString('base64')}};
    const derived='La opción que ves en esa imagen está aquí.';
    const step:import('../src/agent-runtime/engine/model.js').StepModel['step']=async(input,_signal,delta)=>{
      expect(input.tools.map(t=>t.name)).toEqual(['screen_point']);
      const current=[...input.messages].reverse().find(m=>m.role==='user');expect(current?.content).toContain('Señala dónde tocar');
      expect(current?.image?.data()).toEqual(Buffer.from(seen.image!.data,'base64'));
      expect(input.context).toContain('Ajustes');expect(`${input.instructions}\n${input.context}`).not.toContain(seen.id);
      if(!input.exchanges.length)return {usage:{},toolCalls:[{id:'point-pixel',name:'screen_point',input:{x:90,y:180}}]};
      expect(input.exchanges[0]!.result).toContain('confirmó');await delta(derived);return {usage:{},toolCalls:[]};
    };
    engine=new AgentConversationEngine({pool,conversations,runtime,activity,attempts:new AgentAttemptStore(pool),memory:new AgentMemoryStore(pool),jobs:new AgentJobStore(pool),
      runner:{wake:vi.fn(),cancel:vi.fn()},models:{create:()=>({provider:'fake',model:'fake',images:true,step,maxOutputTokens:1024,contextWindowTokens:147456,maxContextTokens:147456})}},async()=>'',vi.fn());
    const events:AgentEvent[]=[];
    for await(const event of engine.stream(person,{clientTurnId:randomUUID(),text:'Señala dónde tocar',surface:'companion',screen:'companion:screen',observation:seen,clientCapabilities:{screenHints:1}},new AbortController().signal)){
      events.push(event);if(event.type==='screen_hint'){
        expect(event).not.toHaveProperty('alias');expect(event.rect).toEqual({left:858,top:1758,right:942,bottom:1842});
        await engine.screenReceipt(person,event.id,{observationId:seen.id,revision:seen.revision,accepted:true});
      }
    }
    expect(events.at(-1)).toEqual({type:'done'});expect(events.some(e=>e.type==='text'&&e.delta===derived)).toBe(true);
    for(const table of['turns','messages','tool_calls','tool_results','trace_payloads','model_inputs','model_events','context_events','jobs','job_events','memories','checkpoints']){
      const rows=(await pool.query(`SELECT * FROM agent_runtime.${table} WHERE user_id=$1`,[person.userId])).rows;
      expect(JSON.stringify(rows),table).not.toContain(seen.image!.data);expect(JSON.stringify(rows),table).not.toContain(derived);
    }
    expect(await activity.history(person,1)).toEqual([]);
  });
  it.each(['text-model','invalid-image','expired-image'] as const)('keeps the spoken request usable without image or pointer when %s',async(mode)=>{
    const seen:ScreenObservation={...observation(),packageName:'example.anyapp',window:{left:0,top:0,right:1080,bottom:2400},nodes:[],validForMs:30000,
      image:{mediaType:'image/jpeg',width:mode==='invalid-image'?109:108,height:240,data:readFileSync(new URL('./fixtures/screen-vision.jpg',import.meta.url)).toString('base64')},
      ...(mode==='expired-image'?{capturedAt:new Date(Date.now()-31000).toISOString()}: {})};
    const step:import('../src/agent-runtime/engine/model.js').StepModel['step']=async(input,_signal,delta)=>{
      expect(input.messages.every(m=>!m.image)).toBe(true);expect(input.tools).toEqual([]);expect(input.context).toContain('No recibiste una imagen válida');
      await delta('Cuéntame qué ves y te oriento con calma.');return {usage:{},toolCalls:[]};
    };
    engine=new AgentConversationEngine({pool,conversations,runtime,activity,attempts:new AgentAttemptStore(pool),memory:new AgentMemoryStore(pool),jobs:new AgentJobStore(pool),
      runner:{wake:vi.fn(),cancel:vi.fn()},models:{create:()=>({provider:'fake',model:'fake',images:mode!=='text-model',step,maxOutputTokens:1024,contextWindowTokens:147456,maxContextTokens:147456})}},async()=>'',vi.fn());
    const events:AgentEvent[]=[];
    for await(const event of engine.stream(person,{clientTurnId:randomUUID(),text:'Ayúdame con esta pantalla',surface:'companion',observation:seen,clientCapabilities:{screenHints:1}},new AbortController().signal))events.push(event);
    expect(events.at(-1)).toEqual({type:'done'});expect(events.some(e=>e.type==='screen_hint')).toBe(false);
    expect((await pool.query('SELECT status,ephemeral_screen FROM agent_runtime.turns WHERE user_id=$1',[person.userId])).rows).toEqual([{status:'completed',ephemeral_screen:true}]);
  });
  it('uses transient controls, accepts a software signal receipt, and stores neither node labels, rectangle arguments nor derived prose',async()=>{
    const seen=observation(),text='Etiqueta privada ficticia: toca ese control.';
    const step:import('../src/agent-runtime/engine/model.js').StepModel['step']=async(input,_signal,delta)=>{
      expect(input.tools.every(t=>['runtime_load_skill','phone_guide','screen_point'].includes(t.name))).toBe(true);
      expect(input.context).toContain(seen.nodes[0]!.label);
      if(!input.exchanges.length)return {usage:{},toolCalls:[{id:'point-one',name:'screen_point',input:{alias:'elemento-1'}}]};
      expect(input.exchanges[0]!.result).toContain('aceptó la señal');await delta(text);return {usage:{},toolCalls:[]};
    };
    engine=new AgentConversationEngine({pool,conversations,runtime,activity,attempts:new AgentAttemptStore(pool),memory:new AgentMemoryStore(pool),jobs:new AgentJobStore(pool),
      runner:{wake:vi.fn(),cancel:vi.fn()},models:{create:()=>({provider:'fake',model:'fake',step,maxOutputTokens:1024,contextWindowTokens:147456,maxContextTokens:147456})}},async()=>'',vi.fn());
    const events:AgentEvent[]=[];
    for await(const event of engine.stream(person,{clientTurnId:randomUUID(),text:'Señálame el control',surface:'companion',observation:seen,clientCapabilities:{screenHints:1}},new AbortController().signal)){
      events.push(event);if(event.type==='screen_hint')await engine.screenReceipt(person,event.id,{observationId:seen.id,revision:seen.revision,accepted:true});
    }
    expect(events.at(-1)).toEqual({type:'done'});expect(events.some(e=>e.type==='text')).toBe(true);
    const turn=events.find(e=>e.type==='turn');if(turn?.type!=='turn')throw Error('missing turn');
    expect(turn.ephemeralScreen).toBe(true);
    await conversations.recordPlayback(person,turn.turnId,{heardMs:null,interrupted:false});
    for(const table of['messages','tool_calls','tool_results','trace_payloads','model_inputs','model_events','context_events','jobs','job_events','memories','checkpoints']){
      const rows=(await pool.query(`SELECT * FROM agent_runtime.${table} WHERE user_id=$1`,[person.userId])).rows;
      expect(JSON.stringify(rows),table).not.toContain('Etiqueta privada ficticia');
      expect(JSON.stringify(rows),table).not.toContain('elemento-1');
    }
    expect((await pool.query('SELECT completed_text,ephemeral_screen FROM agent_runtime.turns WHERE user_id=$1',[person.userId])).rows).toEqual([{completed_text:null,ephemeral_screen:true}]);
    expect(await activity.history(person,1)).toEqual([]);
    expect(JSON.stringify(await conversations.context(person))).not.toContain('Etiqueta privada ficticia');
  });
});
