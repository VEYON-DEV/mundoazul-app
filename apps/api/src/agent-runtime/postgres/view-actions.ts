import type pg from 'pg';
import { z } from 'zod';
import { agentViewReceiptSchema,notebookTargetSchema,type AssistantTarget } from '@mundoazul/shared';
import { AgentStoreFailure,type AgentIdentity,type AgentTurn } from '../conversation/ports.js';
import { inPersonTransaction } from '../../db/person-transaction.js';
import { personalTurnText } from '../../personalization/context-privacy.js';
import { lockedRoot } from './conversation-root.js';

export class AgentViewActions{
  constructor(private readonly pool:pg.Pool){}
  private transaction<T>(identity:AgentIdentity,run:(client:pg.PoolClient)=>Promise<T>){return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),run);}
  request(identity:AgentIdentity,turn:AgentTurn,callId:string,raw:AssistantTarget){
    const parsed=notebookTargetSchema.safeParse(raw);if(!parsed.success)throw new AgentStoreFailure('invalid_input');
    return this.transaction(identity,async client=>{
      await personalTurnText(client,identity,turn);
      await client.query('SELECT personalization.prune_view_actions($1)',[identity.userId]);
      const row=(await client.query(`INSERT INTO agent_runtime.view_actions(user_id,session_id,turn_id,context_epoch,generation,source_call_id,target)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(user_id,turn_id,source_call_id) DO NOTHING RETURNING id`,
        [identity.userId,identity.sessionId,turn.id,turn.contextEpoch,turn.generation,callId,JSON.stringify(parsed.data)])).rows[0];
      if(row)return row.id as string;
      const old=(await client.query(`SELECT id FROM agent_runtime.view_actions WHERE user_id=$1 AND turn_id=$2 AND source_call_id=$3 AND target=$4::jsonb`,
        [identity.userId,turn.id,callId,JSON.stringify(parsed.data)])).rows[0];
      if(!old)throw new AgentStoreFailure('conflict');return old.id as string;
    });
  }
  receipt(identity:AgentIdentity,id:unknown,raw:unknown){
    const parsed=agentViewReceiptSchema.safeParse(raw);if(!parsed.success||!z.uuid().safeParse(id).success)throw new AgentStoreFailure('invalid_input');
    return this.transaction(identity,async client=>{
      const root=await lockedRoot(client,identity.userId),body=parsed.data;
      const row=(await client.query(`SELECT a.*,a.expires_at>clock_timestamp() AND EXISTS(
        SELECT 1 FROM agent_runtime.audio_leases l JOIN agent_runtime.turns t ON t.user_id=l.user_id AND t.id=l.turn_id
        WHERE l.user_id=a.user_id AND l.session_id=a.session_id AND l.turn_id=a.turn_id
        AND t.status IN('active','completed')) AS valid FROM agent_runtime.view_actions a
        WHERE a.user_id=$1 AND a.session_id=$2 AND a.id=$3 AND a.target=$4::jsonb FOR UPDATE OF a`,[identity.userId,identity.sessionId,id,JSON.stringify(body.target)])).rows[0];
      if(!row)throw new AgentStoreFailure('not_found');
      if(Number(row.context_epoch)!==root.contextEpoch||Number(row.generation)!==root.generation||!row.valid)throw new AgentStoreFailure('lease_lost');
      if(row.state!=='requested'){
        if(row.state!==body.state||row.view_revision!==body.viewRevision)throw new AgentStoreFailure('conflict');
        return {accepted:true};
      }
      await client.query(`UPDATE agent_runtime.view_actions SET state=$4,view_revision=$5,observed_at=clock_timestamp()
        WHERE user_id=$1 AND session_id=$2 AND id=$3`,[identity.userId,identity.sessionId,id,body.state,body.viewRevision]);
      // Que se mostró ya lo dice el resultado de abrir_cuaderno; solo se avisa si la app no pudo mostrarla.
      if(body.state!=='rendered')await client.query(`INSERT INTO agent_runtime.context_events(user_id,conversation_id,context_epoch,source_key,provenance,content)
        VALUES($1,$2,$3,$4,'app_activity',$5) ON CONFLICT DO NOTHING`,[identity.userId,root.id,root.contextEpoch,`view:${id}`,
        `La app informó que no mostró la página solicitada (${body.state==='denied'?'no disponible':'solicitud obsoleta'}). No afirmes que se abrió. Aviso silencioso.`]);
      return {accepted:true};
    });
  }
}
