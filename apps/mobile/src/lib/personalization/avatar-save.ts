import { avatarConfigSchema,type AvatarConfig } from '@mundoazul/shared';
import { z } from 'zod';
import type { PersonalIdentity } from './command-session';
export interface AvatarSaveInput {config:AvatarConfig;source?:'manual'|'fotos';baseRevision:number;proposalId?:string}
interface Body {config:AvatarConfig;source:'manual'|'fotos';baseRevision:number;operationId:string;proposalId?:string}
export interface AvatarSaveResult {avatar:AvatarConfig;avatarRevision:number}
interface Port {operationId():string;write(owner:PersonalIdentity,body:Body,signal:AbortSignal):Promise<unknown>;code(error:unknown):string|null;status(error:unknown):number|null}
const resultSchema=z.object({avatar:avatarConfigSchema,avatarRevision:z.number().int().positive()});
/** The editor supplies its opening revision. Unknown writes stay bound to that exact immutable proposal. */
export class AvatarSaveSession {
  private owner:PersonalIdentity|null=null;
  private pending:{signature:string;body:Body}|null=null;
  private running=false;
  private sequence=0;
  private abort:AbortController|null=null;
  constructor(private readonly port:Port){}
  setIdentity(owner:PersonalIdentity|null){
    if(this.owner?.userId===owner?.userId&&this.owner?.sessionId===owner?.sessionId)return;
    this.sequence++;this.abort?.abort();this.owner=owner;this.pending=null;this.running=false;
  }
  pendingInput(owner:PersonalIdentity|null):AvatarSaveInput|null{
    if(!owner||this.owner?.userId!==owner.userId||this.owner.sessionId!==owner.sessionId||!this.pending)return null;
    const {operationId:ignored,...input}=this.pending.body;
    return structuredClone(input);
  }
  async save(owner:PersonalIdentity|null,input:AvatarSaveInput):Promise<AvatarSaveResult>{
    this.setIdentity(owner);
    if(!owner)throw Error('Vuelve a entrar antes de guardar tu personaje.');
    if(this.running)throw Error('Espera a que termine el guardado.');
    const config=avatarConfigSchema.parse(input.config),source=input.source??'manual';
    if(!Number.isInteger(input.baseRevision)||input.baseRevision<0)throw Error('Vuelve a abrir el editor antes de guardar.');
    const proposal=input.proposalId?{proposalId:input.proposalId}:{};
    const signature=JSON.stringify({config,source,baseRevision:input.baseRevision,...proposal});
    if(this.pending&&this.pending.signature!==signature)throw Error('El guardado anterior sigue sin confirmar. Reintenta la misma propuesta antes de cambiarla.');
    const uncertain=Boolean(this.pending);
    this.pending??={signature,body:{config,source,baseRevision:input.baseRevision,operationId:this.port.operationId(),...proposal}};
    const sequence=++this.sequence,body=this.pending.body;
    this.abort=new AbortController();this.running=true;
    try{
      const saved=resultSchema.parse(await this.port.write(owner,body,this.abort.signal));
      if(sequence!==this.sequence)throw Error('Tu sesión cambió. Revisa el personaje de esta cuenta.');
      this.pending=null;return saved;
    }catch(error){
      if(sequence!==this.sequence)throw Error('Tu sesión cambió. Revisa el personaje de esta cuenta.');
      const status=this.port.status(error),code=this.port.code(error);
      if(code==='avatar_conflict'||status===404||!uncertain&&status!==null&&[400,401,403,409,422].includes(status))this.pending=null;
      throw error;
    }finally{if(sequence===this.sequence)this.running=false;}
  }
}
