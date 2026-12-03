import { planExecutionSchema,type PlanExecution } from '@mundoazul/shared';
import type { PersonalIdentity } from './command-session';
interface Port {
  operationId():string;
  write(owner:PersonalIdentity,body:{operationId:string;itemId:string},signal:AbortSignal):Promise<unknown>;
  status(error:unknown):number|null;
}
/** Starts remain in RAM until known; an unknown start is retried with its exact original operation. */
export class PlanLaunch {
  private owner:PersonalIdentity|null=null;
  private pending:{activityId:string;body:{operationId:string;itemId:string}}|null=null;
  private sequence=0;
  private running=false;
  private abort:AbortController|null=null;
  constructor(private readonly port:Port){}
  setIdentity(owner:PersonalIdentity|null){
    if(this.owner?.userId===owner?.userId&&this.owner?.sessionId===owner?.sessionId)return;
    this.sequence++;this.abort?.abort();this.owner=owner;this.pending=null;this.running=false;
  }
  async start(activityId:string,itemId:string):Promise<PlanExecution>{
    const owner=this.owner;
    if(!owner)throw Error('Vuelve a entrar para comenzar tu práctica.');
    if(this.running)throw Error('Espera a que termine el pedido actual.');
    if(this.pending&&(this.pending.body.itemId!==itemId||this.pending.activityId!==activityId))throw Error('El inicio anterior sigue sin confirmar. Toca la misma práctica para comprobarlo.');
    const uncertain=Boolean(this.pending);
    this.pending??={activityId,body:{operationId:this.port.operationId(),itemId}};
    const request=this.pending,sequence=++this.sequence;
    this.running=true;this.abort=new AbortController();
    const current=()=>sequence===this.sequence;
    try{
      const run=planExecutionSchema.parse(await this.port.write(owner,request.body,this.abort.signal));
      if(!current())throw Error('Tu sesión cambió; vuelve a tu cuaderno.');
      if(run.activityId!==activityId||run.itemId!==itemId)throw Error('El recibo no corresponde a esta actividad. Vuelve a tu cuaderno.');
      this.pending=null;return run;
    }catch(error){
      if(!current())throw Error('Tu sesión cambió; vuelve a tu cuaderno.');
      const status=this.port.status(error);
      if(!uncertain&&status!==null&&[400,401,403,404,409,422,429].includes(status))this.pending=null;
      throw error;
    }finally{if(current())this.running=false;}
  }
}
