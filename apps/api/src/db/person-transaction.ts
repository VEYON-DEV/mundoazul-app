import { UnauthorizedException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type pg from 'pg';
import type { AgentIdentity } from '../agent-runtime/conversation/ports.js';
import { inAgentTransaction } from '../agent-runtime/postgres/transaction.js';
import { asUser,type Tx } from './as-user.js';
import type { Db } from './client.js';

async function sessionFence<T>(valid:()=>Promise<boolean>,expired:()=>Error,work:()=>Promise<T>):Promise<T>{
  if(!await valid())throw expired();
  const result=await work();
  if(!await valid())throw expired();
  return result;
}
/** One lock order and before/after session fence for every private pg-backed domain. SQL work only. */
export function inPersonTransaction<T>(pool:pg.Pool,identity:AgentIdentity,expired:()=>Error,work:(client:pg.PoolClient)=>Promise<T>):Promise<T>{
  return inAgentTransaction(pool,identity,async client=>{
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||$1,0))",[identity.userId]);
    return sessionFence(async()=>(await client.query('SELECT agent_runtime.person_session_valid() AS valid')).rows[0]?.valid===true,
      expired,()=>work(client));
  });
}
/** Drizzle shares the same fence; asUser acquires the canonical lock before any row lock. */
export function asPersonTransaction<T>(db:Db,identity:AgentIdentity,work:(tx:Tx)=>Promise<T>,
  expired:()=>Error=()=>new UnauthorizedException('Tu sesión terminó. Vuelve a entrar.')):Promise<T>{
  return asUser(db,identity.userId,async tx=>{
    await tx.execute(sql`SELECT set_config('app.session_id',${identity.sessionId},true)`);
    return sessionFence(async()=>(await tx.execute(sql`SELECT agent_runtime.person_session_valid() AS valid`)).rows[0]?.valid===true,
      expired,()=>work(tx));
  });
}
