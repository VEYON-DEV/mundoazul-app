import { agentViewReceiptSchema,notebookTargetSchema,type AgentViewReceipt,type AssistantTarget } from '@mundoazul/shared';
import type { PersonalIdentity } from './command-session';

type Target=Extract<AssistantTarget,{kind:'notebook'}>;
interface Request{id:string;target:Target;owner:PersonalIdentity;expiresAt:number;attempted:boolean}
interface Ports{now():number;send(owner:PersonalIdentity,id:string,body:AgentViewReceipt,signal:AbortSignal):Promise<'accepted'|'discarded'|'unknown'>}
const key=(owner:PersonalIdentity|null)=>JSON.stringify(owner?[owner.userId,owner.sessionId]:null);
/** Only a callback from the actual visible page can send a rendered observation. RAM, account/session fenced. */
export class NotebookViewRequests{
  private owner:PersonalIdentity|null=null;private request:Request|null=null;private abort:AbortController|null=null;
  private readonly listeners=new Set<()=>void>();
  constructor(private readonly ports:Ports){}
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
  snapshot=()=>this.request;
  private publish(){for(const listener of this.listeners)listener();}
  setIdentity(owner:PersonalIdentity|null){if(key(owner)===key(this.owner))return;this.abort?.abort();this.abort=null;this.owner=owner;this.request=null;this.publish();}
  receive(id:string,raw:Target){
    if(!this.owner||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return false;
    const parsed=notebookTargetSchema.safeParse(raw);if(!parsed.success)return false;
    if(this.request?.id===id)return true;
    this.abort?.abort();this.request={id,target:parsed.data,owner:this.owner,expiresAt:this.ports.now()+30000,attempted:false};this.publish();return true;
  }
  async observed(target:Target,revision:number,state:AgentViewReceipt['state']='rendered'){
    const request=this.request,parsed=agentViewReceiptSchema.safeParse({target,state,viewRevision:revision});
    if(!request||request.attempted||key(request.owner)!==key(this.owner)||this.ports.now()>=request.expiresAt
      ||!parsed.success||JSON.stringify(request.target)!==JSON.stringify(parsed.data.target))return false;
    request.attempted=true;const abort=new AbortController();this.abort=abort;
    const owns=()=>this.request===request&&key(this.owner)===key(request.owner)&&!abort.signal.aborted;
    try{
      let result=await this.ports.send(request.owner,request.id,parsed.data,abort.signal);
      if(result==='unknown'&&owns())result=await this.ports.send(request.owner,request.id,parsed.data,abort.signal);
      if(!owns())return false;
      if(result!=='unknown'){this.request=null;this.publish();}return result==='accepted';
    }catch{return false;}finally{if(this.abort===abort)this.abort=null;}
  }
}
