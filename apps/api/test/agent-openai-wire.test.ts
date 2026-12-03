import { createOpenAI } from '@ai-sdk/openai';
import { createGroq } from '@ai-sdk/groq';
import { describe,expect,it,vi } from 'vitest';
import { boundedStepFetch,companionStep } from '../src/agent-runtime/providers/companion-step.js';
import type { LanguageProvider,StepRequest } from '../src/agent-runtime/engine/model.js';
import { createAgentTools,type ToolContext } from '../src/agent-runtime/engine/tools.js';
import { TurnGuides } from '../src/agent-runtime/engine/guides.js';
import { runtimeDefaults } from '../src/agent-runtime/runtime/defaults.js';
import { loadEnv } from '../src/env.js';
import { supportsOpenAIStrict } from '../src/agent-runtime/providers/tool-declarations.js';

const response=()=>new Response([
  {id:'fixture',created:0,model:'fixture',object:'chat.completion.chunk',choices:[{index:0,delta:{role:'assistant',content:'Listo.'},finish_reason:null}]},
  {id:'fixture',created:0,model:'fixture',object:'chat.completion.chunk',choices:[{index:0,delta:{},finish_reason:'stop'}]},
].map(chunk=>`data: ${JSON.stringify(chunk)}\n\n`).join('')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
const parameters={type:'object',properties:{section:{type:'string',enum:['goals']},alias:{type:'string'}},required:['section'],additionalProperties:false};
const request:StepRequest={instructions:'Consulta.',messages:[{role:'user',content:'Mis objetivos'}],exchanges:[],maxOutputTokens:512,
  tools:[{name:'consultar_cuaderno',description:'Consulta por apartado y alias opcional.',parameters,bytes:300}]};

describe('OpenAI-compatible strict flags on the actual SDK wire, without network',()=>{
  it.each(['openai','groq'] as const)('%s serializes the real 23-tool app set with the matching strict policy',async(provider)=>{
    const configuration=runtimeDefaults(loadEnv({NODE_ENV:'test',DATABASE_URL:'unused',BETTER_AUTH_URL:'http://localhost:3100',BETTER_AUTH_SECRET:'x'.repeat(32)}));
    const tools=createAgentTools({runtime:{configuration},guides:new TurnGuides([],configuration.editorial.skills),guidanceOnly:false,personal:{},jobs:{},memory:{}} as unknown as ToolContext).map(tool=>tool.declaration);
    expect(tools).toHaveLength(23);
    const transport=vi.fn<typeof fetch>(async(_url,init)=>{
      const body=JSON.parse(String(init?.body));expect(body.tools).toHaveLength(tools.length);
      for(const tool of body.tools)expect(tool.function.strict,tool.function.name).toBe(supportsOpenAIStrict(tools.find(declaration=>declaration.name===tool.function.name)!.parameters));
      expect(body.tools.find((tool:any)=>tool.function.name==='consultar_cuaderno').function.strict).toBe(false);
      expect(body.tools.find((tool:any)=>tool.function.name==='screen_open').function.strict).toBe(true);
      return response();
    });
    const model=provider==='openai'?createOpenAI({apiKey:'synthetic-key',fetch:boundedStepFetch(transport)}).chat('fixture')
      :createGroq({apiKey:'synthetic-key',fetch:boundedStepFetch(transport)}).languageModel('fixture');
    await companionStep(model,provider,provider==='openai'?'none':'low','chat')({...request,tools},new AbortController().signal,async()=>{});
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it.each(['openai','groq'] as const)('%s sends optional schemas non-strict and fully required closed objects strict',async(provider)=>{
    const transport=vi.fn<typeof fetch>(async(_url,init)=>{
      const body=JSON.parse(String(init?.body));
      expect(body.tools[0].function.strict).toBe(transport.mock.calls.length===2);
      return response();
    });
    const model=provider==='openai'?createOpenAI({apiKey:'synthetic-key',fetch:boundedStepFetch(transport)}).chat('fixture')
      :createGroq({apiKey:'synthetic-key',fetch:boundedStepFetch(transport)}).languageModel('fixture');
    const step=companionStep(model,provider as LanguageProvider,provider==='openai'?'none':'low','chat');
    const heard:string[]=[];
    await step(request,new AbortController().signal,async text=>{heard.push(text);});
    await step({...request,tools:[{...request.tools[0]!,parameters:{...parameters,required:['section','alias']}}]},new AbortController().signal,async()=>{});
    expect(heard).toEqual(['Listo.']);expect(transport).toHaveBeenCalledTimes(2);
  });
});
