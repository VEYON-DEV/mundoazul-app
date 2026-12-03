import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { describe,it,expect,vi } from 'vitest';
import { screenObservationSchema,type ScreenObservation,type ScreenHint } from '@mundoazul/shared';
import { screenImage,screenMessages,screenPixelRect } from '../src/agent-runtime/engine/screen-image.js';
import { AgentScreenHints,AgentScreenScope } from '../src/agent-runtime/engine/screen-guidance.js';
import { languageMessages } from '../src/agent-runtime/providers/language-messages.js';
import type { AgentTurn } from '../src/agent-runtime/conversation/ports.js';
const bytes=readFileSync(new URL('./fixtures/screen-vision.jpg',import.meta.url));
export function visionObservation():ScreenObservation{return {id:randomUUID(),revision:1,packageName:'com.android.settings',windowId:8,displayId:0,
 window:{left:0,top:0,right:1080,bottom:2400},geometry:{widthPx:1080,heightPx:2400,rotation:0,densityDpi:420,bars:[],keyboard:null,cutout:[]},
 capturedAt:new Date().toISOString(),validForMs:30000,nodes:[],image:{mediaType:'image/jpeg',data:bytes.toString('base64'),width:108,height:240}};}
const person={userId:'screen-user',sessionId:'screen-session'};
const turn={id:randomUUID(),userId:person.userId,sessionId:person.sessionId,conversationId:randomUUID(),contextEpoch:1,generation:1,sourceCursor:1,status:'active',created:true,occurredAt:new Date().toISOString(),interruptedTurnId:null,ephemeralScreen:true} as AgentTurn;
describe('real screen image and pixel pointing in any app',()=>{
 it('admits an image without DOM nodes, for a package other than WhatsApp',()=>{
  const o=visionObservation();expect(screenObservationSchema.safeParse(o).success).toBe(true);
  expect(screenObservationSchema.safeParse({...o,image:undefined}).success).toBe(false);
  expect(screenObservationSchema.safeParse({...o,nodes:[{alias:'elemento-1',label:'private',role:'Button',bounds:o.window,clickable:true,editable:false}]}).success).toBe(false);
 });
 it('transports actual JPEG bytes on the current utterance and omits them from diagnostic JSON',()=>{
  const o=visionObservation(),image=screenImage(o)!;
  const original=[{role:'user' as const,content:'old question'},{role:'assistant' as const,content:'old answer'},{role:'user' as const,content:'¿Dónde toco?'}];
  const prepared=screenMessages(original,image);expect(prepared[0]).toEqual(original[0]);expect(prepared[2]!.content).toBe('¿Dónde toco?');
  expect(prepared[2]!.image?.data()).toEqual(bytes);expect(original[2]).not.toHaveProperty('image');
  expect(languageMessages(prepared,true)[2]).toMatchObject({role:'user',content:[{type:'text',text:'¿Dónde toco?'},{type:'file',mediaType:'image/jpeg',data:bytes}]});
  expect(JSON.stringify(prepared)).not.toContain(o.image!.data);expect(JSON.stringify(prepared)).toContain('"omitted":true');
  expect(()=>languageMessages(prepared,false)).toThrow();
 });
 it('rejects malformed, oversized, dimension-mismatched or wrong-aspect image claims',()=>{
  const o=visionObservation();
  for(const image of [{...o.image!,data:'invalid image'},{...o.image!,width:109},{...o.image!,data:Buffer.alloc(600001,1).toString('base64')}])expect(()=>screenImage({...o,image})).toThrow();
  expect(()=>screenImage({...o,geometry:{...o.geometry,widthPx:2400,heightPx:1080}})).toThrow();
 });
 it('maps image pixels to physical display pixels without accepting out-of-image coordinates',()=>{
  const o=visionObservation();expect(screenPixelRect(o,90,180)).toEqual({left:858,top:1758,right:942,bottom:1842});
  for(const [x,y] of [[-1,1],[108,1],[1,240],[1.2,1],[NaN,1]])expect(screenPixelRect(o,x!,y!)).toBeNull();
 });
 it('offers only readable x/y arguments, verifies the real software receipt and does not imply a tap',async()=>{
  const o=visionObservation(),hints=new AgentScreenHints({fence:async()=>{}}),sent:ScreenHint[]=[];
  const scope=new AgentScreenScope(o,person,turn,hints,h=>sent.push(h));
  expect(scope.tool().declaration.parameters).toMatchObject({additionalProperties:false,required:['x','y']});
  expect(scope.instructions()).toContain('IMAGEN REAL de 108 por 240');expect(scope.instructions()).toContain('cualquier app');
  expect(scope.instructions()).not.toContain(o.image!.data);expect(scope.instructions()).not.toContain(o.id);
  const result=scope.tool().execute({id:'pixel',name:'screen_point',input:{x:90,y:180}},new AbortController().signal);
  expect(sent).toHaveLength(1);expect(sent[0]).not.toHaveProperty('alias');expect(sent[0]!.rect).toEqual(screenPixelRect(o,90,180));
  await hints.receipt(person,sent[0]!.id,{observationId:o.id,revision:o.revision,accepted:true});expect(await result).toContain('confirmó');
  expect(await scope.tool().execute({id:'bad',name:'screen_point',input:{x:200,y:0}},new AbortController().signal)).toContain('fuera');expect(sent).toHaveLength(1);
 });
 it('rejects expired screenshots instead of replaying an old pointer',async()=>{
  const o={...visionObservation(),capturedAt:new Date(Date.now()-31000).toISOString()},emit=vi.fn();
  const scope=new AgentScreenScope(o,person,turn,new AgentScreenHints({fence:async()=>{}}),emit);
  expect(await scope.tool().execute({id:'expired',name:'screen_point',input:{x:1,y:1}},new AbortController().signal)).toContain('venció');expect(emit).not.toHaveBeenCalled();
 });
});
