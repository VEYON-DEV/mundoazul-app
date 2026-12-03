import { createHash } from 'node:crypto';
import { BadRequestException,ConflictException,NotFoundException } from '@nestjs/common';
import { avatarConfigSchema,avatarConfigV3Schema,mergeLegacyWrite,normalizeAvatar,type AvatarConfig } from '@mundoazul/shared';
import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { asPersonTransaction } from '../db/person-transaction.js';

export interface AvatarWriteOptions {sessionId:string;baseRevision?:number;operationId?:string;proposalId?:string}
export interface AvatarRecord {avatar:AvatarConfig;revision:number}
const conflict=()=>new ConflictException({code:'avatar_conflict',message:'Tu personaje cambió mientras editabas. Revisa el guardado actual antes de aplicar tu propuesta.'});

/** Canonical person lock serializes CAS, compatibility merges and account linking. Photos never enter SQL. */
export async function saveAvatarRecord(db:Db,userId:string,raw:unknown,source:'manual'|'fotos',options:AvatarWriteOptions):Promise<AvatarRecord>{
  const legacy=avatarConfigV3Schema.safeParse(raw),current=avatarConfigSchema.safeParse(raw);
  if(!legacy.success&&!current.success)throw new BadRequestException('Revisa las piezas de tu personaje.');
  if(current.success&&(options.baseRevision===undefined||!options.operationId))throw new BadRequestException('Vuelve a abrir el editor antes de guardar tu personaje.');
  if(current.success&&source==='fotos'&&!options.proposalId)throw new BadRequestException('Vuelve a revisar la propuesta de tus fotos antes de guardarla.');
  const body=current.success?current.data:legacy.data!;
  const digest=createHash('sha256').update(JSON.stringify({config:body,source,...(options.proposalId?{proposalId:options.proposalId}:{})})).digest('hex');
  return asPersonTransaction(db,{userId,sessionId:options.sessionId},async tx=>{
    const row=(await tx.execute(sql`SELECT config,revision,last_operation_id,last_write_digest FROM public.avatars WHERE user_id=${userId} FOR UPDATE`)).rows[0];
    if(row&&options.operationId&&row.last_operation_id===options.operationId){
      if(row.last_write_digest!==digest)throw conflict();
      return {avatar:normalizeAvatar(row.config),revision:Number(row.revision)};
    }
    const revision=row?Number(row.revision):0;
    if(options.baseRevision!==undefined&&options.baseRevision!==revision)throw conflict();
    if(options.proposalId&&!(await tx.execute(sql`SELECT 1 FROM public.avatar_proposals WHERE user_id=${userId}
      AND proposal_id=${options.proposalId}::uuid AND expires_at>clock_timestamp()`)).rowCount)throw new NotFoundException('Esa propuesta ya no está disponible. Puedes volver a elegir fotos o editar a mano.');
    const avatar=legacy.success&&row?mergeLegacyWrite(normalizeAvatar(row.config),legacy.data):normalizeAvatar(body);
    await tx.execute(sql`INSERT INTO public.avatars(user_id,config,source,revision,last_operation_id,last_write_digest)
      VALUES(${userId},${JSON.stringify(avatar)}::jsonb,${source},${revision+1},${options.operationId??null}::uuid,${digest})
      ON CONFLICT(user_id) DO UPDATE SET config=excluded.config,source=excluded.source,revision=excluded.revision,
      last_operation_id=excluded.last_operation_id,last_write_digest=excluded.last_write_digest,updated_at=clock_timestamp()`);
    if(options.proposalId)await tx.execute(sql`DELETE FROM public.avatar_proposals WHERE user_id=${userId} AND proposal_id=${options.proposalId}::uuid`);
    return {avatar,revision:revision+1};
  });
}
