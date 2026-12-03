import type { AvatarConfig,AvatarPhotoResult } from '@mundoazul/shared';
import type { AgentIdentity } from '../agent-runtime/conversation/ports.js';

type Code='busy'|'expired'|'unknown'|'cancelled'|'invalid_round'|'operation_conflict'|'rate_limit';
export class AvatarPhotoFailure extends Error {constructor(readonly code:Code){super(code);}}
interface Request {operationId:string;startedAt:string;round:number;baseRevision?:number}
interface Round {digest:string;status:'running'|'completed'|'unknown';result?:AvatarPhotoResult}
interface Operation {
  userId:string;sessionId:string;startedAt:number;expiresAt:number;baseRevision:number;rounds:Map<number,Round>;
  abort:AbortController;closed:boolean;
}
const TTL=10*60_000;

/** Domain admission only: no photos, model, chat, queue or SQL persistence lives here. */
export class AvatarPhotoOperations {
  private readonly operations=new Map<string,Operation>();
  private readonly rate=new Map<string,number[]>();
  private active=0;
  constructor(private readonly now:()=>number=Date.now){}
  private prune(){
    const now=this.now();
    for(const [key,op]of this.operations)if(op.expiresAt<=now&&![...op.rounds.values()].some(r=>r.status==='running'))this.operations.delete(key);
    for(const [key,times]of this.rate){const recent=times.filter(t=>t>now-3_600_000);if(recent.length)this.rate.set(key,recent);else this.rate.delete(key);}
  }
  cancel(owner:AgentIdentity,id:string){
    const op=this.operations.get(owner.userId+':'+id);
    if(!op||op.sessionId!==owner.sessionId)return;
    op.closed=true;op.abort.abort();for(const round of op.rounds.values())round.result=undefined;
  }
  async run(owner:AgentIdentity,request:Request,digest:string,candidate:AvatarConfig|null,
    work:(signal:AbortSignal)=>Promise<AvatarPhotoResult>):Promise<AvatarPhotoResult>{
    const now=this.now(),startedAt=Date.parse(request.startedAt),key=owner.userId+':'+request.operationId;
    if(!Number.isFinite(startedAt))throw new AvatarPhotoFailure('expired');
    if((this.operations.get(key)?.expiresAt??Infinity)<=now)throw new AvatarPhotoFailure('expired');
    this.prune();
    let op=this.operations.get(key);
    if(op&&(op.sessionId!==owner.sessionId||op.startedAt!==startedAt||op.baseRevision!==(request.baseRevision??0)))throw new AvatarPhotoFailure('operation_conflict');
    if(op?.closed)throw new AvatarPhotoFailure('cancelled');
    if(!op&&request.round>0)throw new AvatarPhotoFailure('expired');
    const prior=op?.rounds.get(request.round);
    if(prior){
      if(prior.digest!==digest)throw new AvatarPhotoFailure('operation_conflict');
      if(prior.status==='completed')return structuredClone(prior.result!);
      throw new AvatarPhotoFailure(prior.status==='running'?'busy':'unknown');
    }
    if(request.round<0||request.round>2||!Number.isInteger(request.round)||request.round!==(op?.rounds.size??0))throw new AvatarPhotoFailure('invalid_round');
    if(request.round>0&&JSON.stringify(candidate)!==JSON.stringify(op?.rounds.get(request.round-1)?.result?.proposal))throw new AvatarPhotoFailure('operation_conflict');
    if(this.active>=2)throw new AvatarPhotoFailure('busy');
    if(!op){
      if([...this.operations.values()].some(o=>o.userId===owner.userId&&!o.closed&&o.expiresAt>now&&!o.rounds.get(2)?.result))throw new AvatarPhotoFailure('busy');
      const times=this.rate.get(owner.userId)??[];
      if(times.length>=10)throw new AvatarPhotoFailure('rate_limit');
      if(this.operations.size>=512||this.rate.size>=1024&&!this.rate.has(owner.userId))throw new AvatarPhotoFailure('busy');
      this.rate.set(owner.userId,[...times,now]);
      op={userId:owner.userId,sessionId:owner.sessionId,startedAt,expiresAt:now+TTL,baseRevision:request.baseRevision??0,rounds:new Map(),abort:new AbortController(),closed:false};
      this.operations.set(key,op);
    }
    const round:Round={digest,status:'running'};op.rounds.set(request.round,round);this.active++;
    try{
      const result=await work(op.abort.signal);
      if(op.closed||op.abort.signal.aborted)throw new AvatarPhotoFailure('cancelled');
      if(op.expiresAt<=this.now())throw new AvatarPhotoFailure('expired');
      round.result=structuredClone(result);round.status='completed';return structuredClone(result);
    }catch(error){round.status='unknown';throw error;}
    finally{this.active--;}
  }
}
