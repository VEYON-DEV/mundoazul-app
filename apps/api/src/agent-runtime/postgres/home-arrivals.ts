import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { HOME_GREETING,type HomeArrivalOffer } from '@mundoazul/shared';
import { AgentStoreFailure,type AgentIdentity,type ConversationRoot } from '../conversation/ports.js';
import { inAgentTransaction } from './transaction.js';
import { lockedRoot } from './conversation-root.js';

interface ArrivalRow {
  id:string;session_id:string|null;context_epoch:string;generation:string;lease_until:Date;valid:boolean;
  started_at:Date|null;presented_at:Date|null;spoken_at:Date|null;
}
/** A start is admission only. Only reported paint/speech becomes canonical server context. */
export class HomeArrivalStore {
  constructor(private readonly pool:pg.Pool){}
  private transaction<T>(identity:AgentIdentity,run:(client:pg.PoolClient,root:ConversationRoot)=>Promise<T>){
    return inAgentTransaction(this.pool,identity,async client=>{
      if(!(await client.query('SELECT agent_runtime.person_session_valid() AS valid')).rows[0]?.valid)throw new AgentStoreFailure('lease_lost');
      return run(client,await lockedRoot(client,identity.userId));
    });
  }
  private async row(client:pg.PoolClient,identity:AgentIdentity){
    return (await client.query<ArrivalRow>('SELECT *,lease_until>clock_timestamp() AS valid FROM agent_runtime.home_arrivals WHERE user_id=$1 FOR UPDATE',[identity.userId])).rows[0];
  }
  private async busy(client:pg.PoolClient,identity:AgentIdentity){
    return Boolean((await client.query(`SELECT 1 FROM agent_runtime.turns t JOIN agent_runtime.audio_leases l ON l.user_id=t.user_id AND l.turn_id=t.id
      WHERE t.user_id=$1 AND l.expires_at>clock_timestamp() AND t.status IN('active','completed')
      AND(t.status='active' OR t.playback_status='pending') LIMIT 1`,[identity.userId])).rowCount);
  }
  offer(identity:AgentIdentity):Promise<HomeArrivalOffer|null>{
    return this.transaction(identity,async(client,root)=>{
      const old=await this.row(client,identity);
      if(old?.started_at||await this.busy(client,identity))return null;
      const same=old&&old.session_id===identity.sessionId&&Number(old.context_epoch)===root.contextEpoch&&Number(old.generation)===root.generation;
      if(old?.valid&&!same)return null;
      if(old?.valid&&same)return {id:old.id,text:HOME_GREETING,expiresAt:old.lease_until.toISOString()};
      const id=randomUUID();
      const row=(await client.query<ArrivalRow>(`INSERT INTO agent_runtime.home_arrivals(user_id,id,session_id,context_epoch,generation,lease_until)
        VALUES($1,$2,$3,$4,$5,clock_timestamp()+interval '90 seconds') ON CONFLICT(user_id) DO UPDATE
        SET id=excluded.id,session_id=excluded.session_id,context_epoch=excluded.context_epoch,generation=excluded.generation,lease_until=excluded.lease_until
        WHERE home_arrivals.started_at IS NULL RETURNING *`,[identity.userId,id,identity.sessionId,root.contextEpoch,root.generation])).rows[0];
      return row?{id:row.id,text:HOME_GREETING,expiresAt:row.lease_until.toISOString()}:null;
    });
  }
  private require(row:ArrivalRow|undefined,identity:AgentIdentity,id:string,root:ConversationRoot){
    if(!row||row.id!==id||row.session_id!==identity.sessionId)throw new AgentStoreFailure('not_found');
    if(!row.valid||Number(row.context_epoch)!==root.contextEpoch||Number(row.generation)!==root.generation)throw new AgentStoreFailure('lease_lost');
    return row;
  }
  start(identity:AgentIdentity,id:string){
    return this.transaction(identity,async(client,root)=>{
      const row=this.require(await this.row(client,identity),identity,id,root);
      if(row.started_at)return {created:false};
      if(await this.busy(client,identity))throw new AgentStoreFailure('lease_lost');
      await client.query(`UPDATE agent_runtime.home_arrivals SET started_at=clock_timestamp(),lease_until=clock_timestamp()+interval '90 seconds'
        WHERE user_id=$1 AND id=$2`,[identity.userId,id]);
      return {created:true};
    });
  }
  receipt(identity:AgentIdentity,id:string,state:'presented'|'spoken'){
    return this.transaction(identity,async(client,root)=>{
      const row=this.require(await this.row(client,identity),identity,id,root);
      if(!row.started_at||state==='spoken'&&!row.presented_at)throw new AgentStoreFailure('conflict');
      const column=state==='presented'?'presented_at':'spoken_at';
      if(row[column])return {accepted:true};
      await client.query(`UPDATE agent_runtime.home_arrivals SET ${column}=clock_timestamp() WHERE user_id=$1 AND id=$2`,[identity.userId,id]);
      // Solo el saludo mostrado entra a la conversación, como mensaje del personaje (readAgentContext).
      if(state==='presented')await client.query(`INSERT INTO agent_runtime.context_events(user_id,conversation_id,context_epoch,source_key,provenance,content)
        VALUES($1,$2,$3,$4,'server_event',$5) ON CONFLICT DO NOTHING`,[identity.userId,root.id,root.contextEpoch,`home-arrival:${id}:presented`,
      `Al llegar a Mi casa la app mostró el saludo del personaje: «${HOME_GREETING}».`]);
      return {accepted:true};
    });
  }
}
