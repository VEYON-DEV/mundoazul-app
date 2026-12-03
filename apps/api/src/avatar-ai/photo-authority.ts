import type pg from 'pg';
import { CONSENTS } from '@mundoazul/shared';
import { ConflictException,ForbiddenException,UnauthorizedException } from '@nestjs/common';
import type { AgentIdentity } from '../agent-runtime/conversation/ports.js';
import { inPersonTransaction } from '../db/person-transaction.js';

/** Short SQL fence before and after every photo-model await, never a transaction held over provider I/O. */
export function assertAvatarPhotoAuthority(pool:pg.Pool,identity:AgentIdentity,baseRevision:number){
  return inPersonTransaction(pool,identity,()=>new UnauthorizedException({code:'unauthorized',message:'Tu sesión terminó. Vuelve a entrar.'}),client=>assertAvatarPhotoContext(client,identity,baseRevision));
}
export async function assertAvatarPhotoContext(client:pg.PoolClient,identity:AgentIdentity,baseRevision:number){
    const consent=(await client.query(`SELECT version,accepted FROM public.consents WHERE user_id=$1 AND kind='fotos'
      ORDER BY created_at DESC,id DESC LIMIT 1`,[identity.userId])).rows[0];
    if(!consent?.accepted||consent.version!==CONSENTS.fotos.version)throw new ForbiddenException({code:'consent_required',message:'Primero acepta el uso de tus fotos.'});
    const avatar=(await client.query('SELECT revision FROM public.avatars WHERE user_id=$1',[identity.userId])).rows[0];
    if((avatar?.revision??0)!==baseRevision)throw new ConflictException({code:'avatar_conflict',message:'Tu personaje cambió mientras lo ajustábamos. Conserva tu borrador y revisa el guardado actual.'});
}
