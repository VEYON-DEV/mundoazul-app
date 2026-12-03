import type pg from 'pg';
import { AVATAR_CATALOG_VERSION,avatarConfigSchema,avatarProposalDraftSchema,type AvatarConfig,type AvatarPhotoChange } from '@mundoazul/shared';
import { UnauthorizedException } from '@nestjs/common';
import type { AgentIdentity } from '../agent-runtime/conversation/ports.js';
import { inPersonTransaction } from '../db/person-transaction.js';
import { assertAvatarPhotoContext } from './photo-authority.js';

export class AvatarProposalStore {
  constructor(private readonly pool:pg.Pool){}
  private transaction<T>(identity:AgentIdentity,work:(client:pg.PoolClient)=>Promise<T>){
    return inPersonTransaction(this.pool,identity,()=>new UnauthorizedException('Tu sesión terminó. Vuelve a entrar.'),work);
  }
  save(identity:AgentIdentity,input:{operationId:string;round:number;baseRevision:number;proposal:AvatarConfig;changes:AvatarPhotoChange[];seesCane:boolean},signal?:AbortSignal){
    return this.transaction(identity,async client=>{
      await assertAvatarPhotoContext(client,identity,input.baseRevision);
      signal?.throwIfAborted();
      await client.query('DELETE FROM public.avatar_proposals WHERE user_id=$1 AND expires_at<=clock_timestamp()',[identity.userId]);
      const result=await client.query(`INSERT INTO public.avatar_proposals(user_id,operation_id,round,base_revision,config,changes,sees_cane,catalog_version)
        VALUES($1,$2,$3,$4,$5::jsonb,'[]'::jsonb,false,$6) ON CONFLICT(user_id,operation_id) DO UPDATE
        SET round=excluded.round,config=excluded.config,changes=excluded.changes,sees_cane=excluded.sees_cane,
        updated_at=clock_timestamp(),expires_at=clock_timestamp()+interval '7 days'
        WHERE public.avatar_proposals.round<excluded.round RETURNING proposal_id`,[identity.userId,input.operationId,input.round,input.baseRevision,
        JSON.stringify(avatarConfigSchema.parse(input.proposal)),AVATAR_CATALOG_VERSION]);
      const id=result.rows[0]?.proposal_id??(await client.query('SELECT proposal_id FROM public.avatar_proposals WHERE user_id=$1 AND operation_id=$2',[identity.userId,input.operationId])).rows[0]!.proposal_id;
      await client.query(`DELETE FROM public.avatar_proposals WHERE user_id=$1 AND proposal_id IN(
        SELECT proposal_id FROM public.avatar_proposals WHERE user_id=$1 ORDER BY updated_at DESC,proposal_id DESC OFFSET 32)`,[identity.userId]);
      signal?.throwIfAborted();
      return id as string;
    });
  }
  latest(identity:AgentIdentity){
    return this.transaction(identity,async client=>{
      await client.query('DELETE FROM public.avatar_proposals WHERE user_id=$1 AND expires_at<=clock_timestamp()',[identity.userId]);
      const row=(await client.query(`SELECT p.*,coalesce(a.revision,0) AS current_revision FROM public.avatar_proposals p
        LEFT JOIN public.avatars a USING(user_id) WHERE p.user_id=$1 AND(a.user_id IS NULL OR p.updated_at>a.updated_at)
        ORDER BY p.updated_at DESC,p.proposal_id DESC LIMIT 1`,[identity.userId])).rows[0];
      return row?avatarProposalDraftSchema.parse({id:row.proposal_id,config:row.config,baseRevision:row.base_revision,
        createdAt:row.created_at.toISOString(),expiresAt:row.expires_at.toISOString(),outdated:row.base_revision!==row.current_revision,photosAvailable:false}):null;
    });
  }
  discard(identity:AgentIdentity,id:string){
    return this.transaction(identity,async client=>(await client.query('DELETE FROM public.avatar_proposals WHERE user_id=$1 AND proposal_id=$2 RETURNING operation_id',[identity.userId,id])).rows[0]?.operation_id as string|undefined);
  }
  discardOperation(identity:AgentIdentity,id:string){
    return this.transaction(identity,async client=>{await client.query('DELETE FROM public.avatar_proposals WHERE user_id=$1 AND operation_id=$2',[identity.userId,id]);});
  }
}
