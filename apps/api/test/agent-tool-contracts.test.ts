import { describe, expect, it, vi } from 'vitest';
import { activityById, LETTER_ACTIVITY_IDS } from '@mundoazul/shared';
import { createAgentTools, availableToolGuides,type ToolContext } from '../src/agent-runtime/engine/tools.js';
import { createAssistantTools } from '../src/asistente/assistant-tools.js';
import { TurnGuides } from '../src/agent-runtime/engine/guides.js';
import { runAgentTurn } from '../src/agent-runtime/engine/agent.js';
import { runtimeDefaults } from '../src/agent-runtime/runtime/defaults.js';
import { loadEnv } from '../src/env.js';
import type { StepExchange, StepRequest } from '../src/agent-runtime/engine/model.js';

const configuration=runtimeDefaults(loadEnv({NODE_ENV:'test',DATABASE_URL:'test-only',BETTER_AUTH_URL:'http://localhost:3100',BETTER_AUTH_SECRET:'x'.repeat(32)}));
function context(guidanceOnly=false) {
  const runtime={configuration} as ToolContext['runtime'];
  return {runtime,guides:new TurnGuides([],availableToolGuides(runtime,guidanceOnly)),guidanceOnly,
    emitAction:vi.fn(async()=>{}),personal:{read:vi.fn(async()=>'objetivo-2: Caminar')},jobs:{},memory:{},
  } as unknown as ToolContext;
}
describe('usable avatar contracts on the canonical bounded loop',()=>{
  it('returns a corrective result for bad arguments, then performs only the corrected call',async()=>{
    const c=context(),tools=createAgentTools(c),seen:StepRequest[]=[],saved:StepExchange[]=[];
    await runAgentTurn({tools,guides:c.guides,internalEvent:false,instructions:'Ayuda.',messages:[{role:'user',content:'Mi objetivo'}],history:[],
      signal:new AbortController().signal,trace:{record:vi.fn()},fence:async()=>{},pressure:async()=>{},
      invoke:async(_step,_request,execute)=>execute(),admit:async(_step,n)=>String(n),complete:async(_id,e)=>{saved.push(e);},
      fail:vi.fn(),available:async()=>true,delta:async()=>{},model:{provider:'fake',model:'fake',step:async(input,_signal,delta)=>{
        seen.push(input);
        if(!input.exchanges.length)return {usage:{},toolCalls:[{id:'bad',name:'consultar_cuaderno',input:{section:'goals',alias:'objetivo caminar'}}]};
        if(input.exchanges.length===1){expect(input.exchanges[0]!.result).toContain('alias');return {usage:{},toolCalls:[{id:'good',name:'consultar_cuaderno',input:{section:'goals',alias:'objetivo-2'}}]};}
        await delta('Tu objetivo es caminar.');return {usage:{},toolCalls:[]};
      }}});
    expect(seen).toHaveLength(3);expect(saved).toHaveLength(2);
    expect(c.personal!.read).toHaveBeenCalledTimes(1);
  });
  it('opens a routine without prerequisite tool calls and includes its safety guide for the next answer',async()=>{
    const c=context(),tool=createAgentTools(c).find(t=>t.declaration.name==='activity_open')!;
    const call={id:'open',name:'activity_open',input:tool.parse({activityId:'rutina'})};
    expect(await tool.execute(call,new AbortController().signal)).toContain('solicitud');
    await tool.afterComplete!(call);
    expect(c.emitAction).toHaveBeenCalledWith('open',{kind:'activity',activityId:'rutina'});
    expect(c.guides.render('',[]).instructions).toContain('dolor en el pecho');
  });
  it('offers Mi prueba física only to an app that declares it',async()=>{
    const open=async(therapy:boolean)=>{
      const c={...context(),therapy},tool=createAgentTools(c).find(t=>t.declaration.name==='activity_open')!;
      const result=await tool.execute({id:'open',name:'activity_open',input:{activityId:'terapia'}},new AbortController().signal);
      return {listed:JSON.stringify(tool.declaration.parameters).includes('Mi prueba física'),result};
    };
    // Una app anterior no tiene esa pantalla: ni se le describe ni se prepara la apertura.
    expect(await open(false)).toEqual({listed:false,result:expect.stringContaining('No ejecuté activity_open')});
    expect(await open(true)).toEqual({listed:true,result:expect.stringContaining('solicitud')});
  });
  it('attaches the movement safety guide to Mi prueba física, and not to a desk activity',async()=>{
    for(const [activityId,safety] of [['terapia',true],['agenda',false]] as const){
      const c={...context(),therapy:true},tool=createAgentTools(c).find(t=>t.declaration.name==='activity_open')!;
      const result=await tool.execute({id:'open',name:'activity_open',input:tool.parse({activityId})},new AbortController().signal);
      expect(result.includes('Se adjuntaron'),activityId).toBe(safety);
      expect(c.guides.render('',[]).instructions.includes('dolor en el pecho'),activityId).toBe(safety);
    }
  });
  it('offers readable parameter descriptions and only open islands',()=>{
    const tools=createAgentTools(context()),visit=tools.find(t=>t.declaration.name==='world_visit')!;
    const json=JSON.stringify(visit.declaration.parameters);
    expect(json).toContain('description');expect(json).not.toContain('finanzas');
    expect(JSON.stringify(tools.find(t=>t.declaration.name==='activity_open')!.declaration.parameters)).toContain('Lista del mercado');
  });
  it('describes when the avatar can offer Letters and forbids assuming literacy status',()=>{
    const tools=createAgentTools(context());
    const visit=tools.find(t=>t.declaration.name==='world_visit')!.declaration;
    const open=tools.find(t=>t.declaration.name==='activity_open')!.declaration;
    expect(JSON.stringify(visit.parameters)).toContain('Reino de las Letras');
    expect(JSON.stringify(open.parameters)).toContain('Escribir con el dedo');
    expect(open.description).toContain('solo si la persona pide practicar');
    expect(open.description).toContain('Nunca supongas');
  });
  it('gates all five Letters activities in both runtimes and in missions', () => {
    const tools = createAgentTools(context());
    const open = tools.find(({ declaration }) => declaration.name === 'activity_open')!.declaration;
    const mission = tools.find(({ declaration }) => declaration.name === 'crear_mision')!.declaration;
    const legacyOpen = createAssistantTools().tools.activity_open;
    expect(LETTER_ACTIVITY_IDS).toHaveLength(5);
    for (const { description } of [open, legacyOpen, mission]) {
      for (const id of LETTER_ACTIVITY_IDS) expect(description).toContain(activityById(id)!.title);
      expect(description).toContain('solo si la persona pide practicar');
      expect(description).toContain('Nunca supongas');
    }
    expect(mission.description).not.toMatch(/\babre\b/i);
    expect(mission.description).toContain('incluir en una misión las actividades de Letras');
  });
  it.each([['lee-y-elige', 'Lee y elige'], ['completa-palabra', 'Completa la palabra']])('publishes and opens %s on request', async (activityId, title) => {
    const c = context();
    const tool = createAgentTools(c).find(t => t.declaration.name === 'activity_open')!;
    expect(JSON.stringify(tool.declaration.parameters)).toContain(title);
    const call = { id: 'lectura', name: 'activity_open', input: tool.parse({ activityId }) };
    expect(await tool.execute(call, new AbortController().signal)).toContain('solicitud');
    await tool.afterComplete!(call);
    expect(c.emitAction).toHaveBeenCalledWith('lectura', { kind: 'activity', activityId });
  });
  it('does not claim it attached a movement guide removed from the editorial',async()=>{
    const c={...context(),guides:new TurnGuides([],[])},tool=createAgentTools(c).find(t=>t.declaration.name==='activity_open')!;
    const result=await tool.execute({id:'open',name:'activity_open',input:{activityId:'rutina'}},new AbortController().signal);
    expect(result).toContain('No hay guía de seguridad');expect(result).not.toContain('Se adjuntaron');
  });
  it('does not expose guide cache controls or app navigation in companion mode',()=>{
    const tools=createAgentTools(context(true)),loader=tools.find(t=>t.declaration.name==='runtime_load_skill')!;
    expect(JSON.stringify(loader.declaration.parameters)).not.toContain('force');
    expect(JSON.stringify(loader.declaration.parameters)).not.toContain('world-navigation');
    expect(tools.some(t=>t.declaration.name==='activity_open')).toBe(false);
  });
  it('keeps an invalid guide call corrective in the next step and historical projection',async()=>{
    const c=context(),tool=createAgentTools(c).find(t=>t.declaration.name==='runtime_load_skill')!;
    const call={id:'bad',name:'runtime_load_skill',input:{skillKey:'phone-guidance',force:true}};
    const result=await tool.execute(call,new AbortController().signal),exchange={call,result};
    expect(result).toContain('revisa force');
    expect(c.guides.render('',[exchange]).exchanges[0]!.result).toBe(result);
    expect(c.guides.history([{afterMessage:0,exchanges:[exchange]}])[0]!.exchanges[0]!.result).toBe(result);
    expect(c.guides.current()).toEqual([]);
  });
});
