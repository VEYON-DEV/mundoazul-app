import { createHash } from 'node:crypto';
import type pg from 'pg';
import { AVATAR_CATALOG_VERSION,avatarPhotoRoundSchema,type AvatarPhotoResult } from '@mundoazul/shared';
import { BadRequestException,ServiceUnavailableException } from '@nestjs/common';
import type { AgentRuntimeComponents } from '../agent-runtime/composition.js';
import type { AgentIdentity } from '../agent-runtime/conversation/ports.js';
import type { AgentMessage } from '../agent-runtime/engine/model.js';
import { LanguageImage } from '../agent-runtime/engine/model.js';
import { runStructuredRole } from '../agent-runtime/providers/structured-work.js';
import { applyAvatarPhotoPatch,avatarPhotoPatchSchema } from './photo-patch.js';
import { AvatarVisualCatalog } from './visual-catalog.js';
import { AvatarPhotoOperations } from './photo-operations.js';
import { assertAvatarPhotoAuthority } from './photo-authority.js';
import { avatarImage } from './photo-image.js';
import { AvatarProposalStore } from './proposal-store.js';

const SYSTEM=`Eres el ilustrador del personaje de bloques de MundoAzul. Recibes fotos voluntarias y hojas del catálogo visual real.
Elige piezas por los ALIAS impresos encima de cada celda. Nunca inventes IDs o piezas y no escribas una descripción de la persona.
La foto CARA manda para rostro, pelo, barba y lentes; CUERPO solo para ropa y proporciones visibles. No deduzcas edad, salud, origen ni género.
Registra observations antes de elegir: sombra de luz no es barba, flequillo sobre la frente no es melena y no agregues canas/arrugas por el público de la app.
Cuando un rasgo no se distingue conserva la pieza del borrador; sin arrugas visibles usa wrinkles=0. No cambies nada por un supuesto diagnóstico.
Cada color cambia SOLO su ranura; no uses el acento antiguo. Conserva los colores que no necesiten ajuste.
Un bastón observado se comunica en seesCane: la app pide una elección explícita; nunca lo agregues por tu cuenta.
En un refinamiento compara LAS FOTOS con LOS DOS RENDERS del candidato exacto; cambia como máximo seis campos con un motivo breve sobre las piezas.
La propuesta es privada: la persona la revisará antes de aplicarla. Usa solo proponer_personaje, sin texto de conversación ni instrucciones para otras apps.`;

export class AvatarPhotoRounds {
  private readonly operations=new AvatarPhotoOperations();
  private readonly proposals:AvatarProposalStore;
  constructor(private readonly pool:pg.Pool,private readonly agent:AgentRuntimeComponents|undefined,
    private readonly catalog:Pick<AvatarVisualCatalog,'load'>=new AvatarVisualCatalog()){this.proposals=new AvatarProposalStore(pool);}
  cancel(identity:AgentIdentity,id:string){this.operations.cancel(identity,id);}
  latest(identity:AgentIdentity){return this.proposals.latest(identity);}
  async discard(identity:AgentIdentity,id:string){const operation=await this.proposals.discard(identity,id);if(operation)this.operations.cancel(identity,operation);}
  async discardOperation(identity:AgentIdentity,id:string){this.operations.cancel(identity,id);await this.proposals.discardOperation(identity,id);}
  async round(identity:AgentIdentity,raw:unknown,external:AbortSignal):Promise<AvatarPhotoResult>{
    const parsed=avatarPhotoRoundSchema.safeParse(raw);
    if(!parsed.success)throw new BadRequestException({code:'invalid_input',message:'Vuelve a elegir tus fotos y el personaje que quieres ajustar.'});
    const input=parsed.data;
    await assertAvatarPhotoAuthority(this.pool,identity,input.baseRevision);
    if(!this.agent)throw new ServiceUnavailableException({code:'unavailable',message:'El ajuste por fotos todavía no está disponible. Puedes editar tu personaje a mano.'});
    const photos=input.images.map(photo=>({photo,image:avatarImage(photo)}));
    const renders=input.candidate?.renders.map(render=>({render,image:avatarImage(render)}))??[];
    let sheets;
    try{sheets=await this.catalog.load();}catch{throw new ServiceUnavailableException({code:'unavailable',message:'El catálogo visual todavía no está disponible. Puedes editar tu personaje a mano.'});}
    const digest=createHash('sha256').update(JSON.stringify(input)).digest('hex');
    return this.operations.run(identity,input,digest,input.candidate?.config??null,async operationSignal=>{
      const signal=AbortSignal.any([external,operationSignal,AbortSignal.timeout(45_000)]);
      if(signal.aborted)throw new DOMException('Aborted','AbortError');
      await assertAvatarPhotoAuthority(this.pool,identity,input.baseRevision);
      const before=input.candidate?.config??input.baseConfig;
      const messages:AgentMessage[]=[{role:'user',content:`Ronda ${input.round} de 0 a 2. Borrador exacto: ${JSON.stringify(before)}.`},
        ...photos.map(({photo,image})=>({role:'user' as const,content:photo.kind==='cara'?'CARA: rostro, cabello, barba y lentes.':'CUERPO: ropa y proporciones visibles.',image})),
        ...sheets.map(sheet=>({role:'user' as const,content:sheet.label,image:new LanguageImage('image/jpeg',sheet.bytes)})),
        ...renders.map(({render,image})=>({role:'user' as const,content:`Render real ${render.view} del borrador exacto anterior; compáralo con las fotos.`,image}))];
      const sourceKey=createHash('sha256').update(identity.userId).digest('hex')+':'+input.operationId+':r'+input.round;
      const output=await runStructuredRole(this.agent!,identity,'avatar',SYSTEM,messages,avatarPhotoPatchSchema,signal,sourceKey);
      await assertAvatarPhotoAuthority(this.pool,identity,input.baseRevision);
      if(signal.aborted)throw new DOMException('Aborted','AbortError');
      const patch=applyAvatarPhotoPatch(before,output,input.round);
      const proposalId=await this.proposals.save(identity,{operationId:input.operationId,round:input.round,baseRevision:input.baseRevision,...patch},signal);
      return {proposalId,operationId:input.operationId,round:input.round,baseRevision:input.baseRevision,catalogVersion:AVATAR_CATALOG_VERSION,...patch,canRefine:input.round<2};
    });
  }
}
