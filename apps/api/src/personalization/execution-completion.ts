import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { CompleteActivityInput,CompleteResponse } from '@mundoazul/shared';
import type { Tx } from '../db/as-user.js';

interface BoundExecution { id:string;digest:string;previous:CompleteResponse|null }
function canonical(value:unknown):unknown {
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)]));
  return value;
}
const conflict=()=>new ConflictException({code:'execution_conflict',message:'Esta práctica ya terminó o corresponde a otra sesión. Vuelve a tu cuaderno.'});

/** Called under the same canonical person lock as the activity log and wallet mutation. */
export async function lockExecution(tx:Tx,userId:string,sessionId:string|undefined,activityId:string,input:CompleteActivityInput):Promise<BoundExecution|null>{
  if(!input.executionId)return null;
  const {executionId,...result}=input;
  const digest=createHash('sha256').update(JSON.stringify(canonical(result))).digest('hex');
  const row=(await tx.execute(sql`SELECT *,expires_at>clock_timestamp() AS valid FROM personalization.plan_executions
    WHERE user_id=${userId} AND execution_id=${executionId}::uuid FOR UPDATE`)).rows[0];
  if(!row||!sessionId||row.session_id!==sessionId||row.activity_id!==activityId)throw conflict();
  if(row.completion_response){
    if(row.completion_digest!==digest)throw conflict();
    return {id:executionId,digest,previous:row.completion_response as CompleteResponse};
  }
  if(!row.valid)throw conflict();
  return {id:executionId,digest,previous:null};
}
export async function finishExecution(tx:Tx,userId:string,bound:BoundExecution|null,response:CompleteResponse){
  if(bound)await tx.execute(sql`UPDATE personalization.plan_executions SET completion_digest=${bound.digest},
    completion_response=${JSON.stringify(response)}::jsonb WHERE user_id=${userId} AND execution_id=${bound.id}::uuid`);
}
