import type pg from 'pg';
import { limaDate,planExecutionSchema,planExecutionStartSchema,type PlanExecution } from '@mundoazul/shared';
import type { AgentIdentity } from '../agent-runtime/conversation/ports.js';
import { inPersonTransaction } from '../db/person-transaction.js';
import { JourneyFailure } from './journey-failure.js';
import { planIsOutdated } from './plan-inputs.js';

function dto(row:Record<string,unknown>):PlanExecution {
  return planExecutionSchema.parse({id:row.execution_id,planId:row.plan_id,planVersion:row.plan_version,itemId:row.item_id,
    activityId:row.activity_id,mode:row.mode,factsRevision:row.facts_revision,goalsRevision:row.goals_revision,
    startedAt:(row.started_at as Date).toISOString(),expiresAt:(row.expires_at as Date).toISOString()});
}
/** A start binds the current plan once. Ficha changes never retarget a running exercise. */
export class PersonalPlanExecutionStore {
  constructor(private readonly pool:pg.Pool){}
  private transaction<T>(identity:AgentIdentity,action:(client:pg.PoolClient)=>Promise<T>):Promise<T>{
    return inPersonTransaction(this.pool,identity,()=>new JourneyFailure('session_expired'),action);
  }
  read(identity:AgentIdentity,id:string){
    if(!planExecutionSchema.shape.id.safeParse(id).success)throw new JourneyFailure('invalid_input');
    return this.transaction(identity,async client=>{
      const row=(await client.query(`SELECT * FROM personalization.plan_executions
        WHERE user_id=$1 AND execution_id=$2 AND session_id=$3 AND expires_at>clock_timestamp()`,[identity.userId,id,identity.sessionId])).rows[0];
      if(!row)throw new JourneyFailure('not_found');return dto(row);
    });
  }
  start(identity:AgentIdentity,raw:unknown){
    const parsed=planExecutionStartSchema.safeParse(raw);if(!parsed.success)throw new JourneyFailure('invalid_input');
    const input=parsed.data;
    return this.transaction(identity,async client=>{
      const previous=(await client.query('SELECT * FROM personalization.plan_executions WHERE user_id=$1 AND operation_id=$2',[identity.userId,input.operationId])).rows[0];
      if(previous){
        if(previous.item_id!==input.itemId)throw new JourneyFailure('operation_conflict');
        if(previous.session_id!==identity.sessionId||previous.expires_at<=new Date())throw new JourneyFailure('invalid_transition');
        return dto(previous);
      }
      const item=(await client.query(`SELECT i.*,i.day::text AS canonical_day,p.version,p.state,p.facts_revision,p.goals_revision,p.source_digest,
        s.goals_revision AS current_goals,coalesce(f.revision,0) AS current_facts FROM personalization.personal_plan_items i
        JOIN personalization.personal_plan_versions p USING(user_id,plan_id)
        JOIN personalization.journey_state s USING(user_id)
        LEFT JOIN personalization.person_state f USING(user_id)
        WHERE i.user_id=$1 AND i.item_id=$2`,[identity.userId,input.itemId])).rows[0];
      if(!item)throw new JourneyFailure('not_found');
      if(item.state!=='active'||item.canonical_day!==limaDate())throw new JourneyFailure('invalid_transition');
      if(await planIsOutdated(client,identity.userId,item))throw new JourneyFailure('stale_plan');
      const rate=(await client.query(`SELECT count(*) FILTER(WHERE started_at>clock_timestamp()-interval '1 minute')::int AS recent,
        count(*)::int AS daily FROM personalization.plan_executions WHERE user_id=$1 AND started_at>clock_timestamp()-interval '1 day'`,[identity.userId])).rows[0]!;
      if(rate.recent>=30||rate.daily>=500)throw new JourneyFailure('rate_limit');
      return dto((await client.query(`INSERT INTO personalization.plan_executions
        (user_id,session_id,operation_id,item_id,plan_id,plan_version,activity_id,mode,facts_revision,goals_revision)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,[identity.userId,identity.sessionId,input.operationId,item.item_id,
        item.plan_id,item.version,item.activity_id,item.mode,item.facts_revision,item.goals_revision])).rows[0]);
    });
  }
}
