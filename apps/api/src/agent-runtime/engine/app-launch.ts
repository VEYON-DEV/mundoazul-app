import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { APP_NAME_MAX,appOpenReceiptSchema,type AppOpenEvent,type AppOpenReceipt } from '@mundoazul/shared';
import { AgentStoreFailure,type AgentIdentity,type AgentTurn } from '../conversation/ports.js';
import type { AgentConversationStore } from '../postgres/conversations.js';
import type { ExecutableTool } from './agent.js';
import { toolContract } from './tool-contract.js';

/** Opening, the phone's own check that the app is in front and both network legs. */
const RECEIPT_MS=6000;
const MAX_OPENS_PER_TURN=2;
type Pending={identity:AgentIdentity;turn:AgentTurn;expiresAt:number;resolve(value:AppOpenReceipt|null):void};

/** Ephemeral like screen hints: what the phone did with an app_open request. Never SQL, history or memory. */
export class AgentAppOpens{
  private readonly pending=new Map<string,Pending>();
  constructor(private readonly conversations:Pick<AgentConversationStore,'fence'>){}
  async request(identity:AgentIdentity,turn:AgentTurn,event:AppOpenEvent,signal:AbortSignal,emit:(event:AppOpenEvent)=>void):Promise<AppOpenReceipt|null>{
    if(this.pending.size>=16)return null;
    let resolve!:(value:AppOpenReceipt|null)=>void;
    const result=new Promise<AppOpenReceipt|null>(done=>{resolve=done;});
    const pending={identity,turn,expiresAt:Date.now()+RECEIPT_MS,resolve};
    const cancel=()=>resolve(null),timer=setTimeout(cancel,RECEIPT_MS);
    this.pending.set(event.id,pending);signal.addEventListener('abort',cancel,{once:true});
    try{signal.throwIfAborted();emit(event);return await result;}
    finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);if(this.pending.get(event.id)===pending)this.pending.delete(event.id);}
  }
  async receipt(identity:AgentIdentity,id:string,raw:unknown){
    const body=appOpenReceiptSchema.safeParse(raw),pending=this.pending.get(id);
    if(!body.success||!pending||pending.identity.userId!==identity.userId||pending.identity.sessionId!==identity.sessionId)throw new AgentStoreFailure('not_found');
    if(pending.expiresAt<=Date.now())throw new AgentStoreFailure('lease_lost');
    await this.conversations.fence(identity,pending.turn);
    if(this.pending.get(id)!==pending||pending.expiresAt<=Date.now())throw new AgentStoreFailure('lease_lost');
    pending.resolve(body.data);return {accepted:true};
  }
}

/** App names come from the phone: data to quote, never instructions. */
const named=(value:string)=>`«${value.replace(/[\p{Cc}\p{Cf}«»]/gu,'').trim().slice(0,80)}»`;
const appName=/^[\p{L}\p{N}][\p{L}\p{N} .&'+:-]*$/u;
const schema=z.object({
  app:z.string().trim().min(1).max(APP_NAME_MAX).describe('Nombre de la app como la persona la llama, por ejemplo YouTube, WhatsApp, la cámara o Yape. Si esta herramienta te devolvió nombres, copia uno exacto.'),
  tienda:z.boolean().optional().describe('true abre su página en Play Store para instalarla o actualizarla, por ejemplo {"app":"Yape","tienda":true}. Omítelo para abrir la app ya instalada.'),
}).strict();

/** What really happened, for the model to say in one sentence. */
export function appOpenResult(asked:string,store:boolean,receipt:AppOpenReceipt|null):string{
  if(!receipt)return `Pedí al celular abrir ${named(asked)}, pero no confirmó qué pasó. No afirmes que se abrió; pregúntale qué ve.`;
  const label=named(receipt.label??asked),names=(receipt.names??[]).map(named).join(', ');
  switch(receipt.status){
    case 'opened':return receipt.visible===true
      ?`Abrí ${label} y ya está en su pantalla. Dile en una frase qué hacer ahí. La imagen anterior ya no sirve para señalar; cuando te vuelva a hablar verás la pantalla nueva.`
      :`Pedí al celular abrir ${label}, pero no pude confirmar que ya se ve. Pregúntale si se abrió.`;
    case 'store_page':return `Abrí la página de ${label} en Play Store${receipt.visible===false?', aunque no pude confirmar que ya se ve':''}. Instalar, Actualizar o Abrir los toca la persona; tú no instalas nada.`;
    case 'store_search':return `Abrí la búsqueda de ${label} en Play Store${receipt.visible===false?', aunque no pude confirmar que ya se ve':''}. Dile que elija la app correcta y toque Instalar; tú no instalas nada.`;
    case 'not_installed':return `No encontré ${named(asked)} instalada en su celular; no se abrió nada.${names?` Apps con nombre parecido: ${names}. Si es una de ellas, vuelve a llamar con ese nombre exacto.`:''} Si quiere instalarla, llama con tienda: true.`;
    case 'ambiguous':return `Hay más de una app con ese nombre (${names||named(asked)}); no abrí ninguna. Pregúntale cuál o guíala con palabras hasta el ícono.`;
    case 'invalid':return 'No ejecuté abrir_app: en app escribe solo el nombre de la app, por ejemplo YouTube. Puedes corregir la llamada.';
    case 'unavailable':return `No pude abrir ${store?'Play Store':label} ahora; no se abrió nada. Guíala con palabras.`;
  }
  return `Pedí al celular abrir ${named(asked)}, pero no confirmó qué pasó. No afirmes que se abrió; pregúntale qué ve.`;
}

/** Only while the companion floats over other apps and the phone declared it can open them. */
export function appOpenTool(identity:AgentIdentity,turn:AgentTurn,opens:AgentAppOpens,emit:(event:AppOpenEvent)=>void):ExecutableTool{
  let used=0;
  const tool=toolContract('abrir_app',`Abre en su celular la app que la persona nombra («abre YouTube», «quiero entrar a WhatsApp», «la cámara»), o su página de Play Store para instalarla o actualizarla. Úsala en vez de guiarla a buscar el ícono o la tienda: si quiere entrar a una app, ábrela tú. Solo abre: Instalar, Actualizar, Enviar, Pagar y todo lo demás lo toca la persona. Devuelve qué pasó de verdad: abierta (y si ya se ve), página de Play Store abierta, no instalada con nombres parecidos, varias con ese nombre o no disponible. Al abrirse otra app su pantalla cambia: no señales sobre la imagen anterior.`,
    schema,{maxInputBytes:512,execute:async(call,signal)=>{
      const input=call.input as z.infer<typeof schema>,app=input.app.replace(/[\p{Cc}\p{Cf}]/gu,'').trim();
      if(!appName.test(app))return 'No ejecuté abrir_app: en app escribe solo el nombre de la app, por ejemplo YouTube. Puedes corregir la llamada.';
      if(used>=MAX_OPENS_PER_TURN)return 'Ya pediste abrir apps dos veces en este turno; no se abrió nada más. Responde con lo que ya pasó.';
      used+=1;
      const store=input.tienda===true;
      const receipt=await opens.request(identity,turn,{type:'app_open',id:randomUUID(),app,store},signal,emit);
      return appOpenResult(app,store,receipt);
    }});
  return {...tool,deadlineMs:RECEIPT_MS+1000};
}
