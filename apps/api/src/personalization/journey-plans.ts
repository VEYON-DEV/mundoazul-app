import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { buildPersonalPlan, type JourneyChange } from '@mundoazul/shared';
import { JourneyFailure } from './journey-failure.js';
import { readPersonalFacts } from './fact-reader.js';
import { readJourney } from './journey-reader.js';
import { personalPlanDigest,planIsOutdated } from './plan-inputs.js';

export async function changePlan(client: pg.PoolClient, userId: string,
  change: Extract<JourneyChange, { type: 'propose_plan' | 'activate_plan' | 'cancel_plan' }>): Promise<string> {
  if (change.type === 'propose_plan') {
    const journey = await readJourney(client,userId);
    const facts = await readPersonalFacts(client,userId);
    const draft = buildPersonalPlan({ facts:facts.facts, goals:journey.goals, startDate:change.startDate, days:change.days });
    const state = (await client.query(`UPDATE personalization.journey_state SET plan_sequence=plan_sequence+1
      WHERE user_id=$1 RETURNING plan_sequence,goals_revision`, [userId])).rows[0]!;
    const id = randomUUID();
    await client.query(`INSERT INTO personalization.personal_plan_versions
      (user_id,plan_id,version,state,facts_revision,goals_revision,rules_version,start_date,days,warnings,source_digest)
      VALUES($1,$2,$3,'draft',$4,$5,'personal-plan-1',$6,$7,$8::jsonb,$9)`,
    [userId,id,state.plan_sequence,facts.revision,state.goals_revision,change.startDate,change.days,JSON.stringify(draft.warnings),await personalPlanDigest(client,userId)]);
    for (const item of draft.items) await client.query(`INSERT INTO personalization.personal_plan_items
      (user_id,item_id,plan_id,day,position,goal_id,milestone_id,activity_id,minutes,mode) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [userId,randomUUID(),id,item.date,item.order,item.goalId,item.milestoneId,item.activityId,item.minutes,item.mode]);
    return id;
  }
  const plan = (await client.query('SELECT * FROM personalization.personal_plan_versions WHERE user_id=$1 AND plan_id=$2 FOR UPDATE', [userId,change.planId])).rows[0];
  if (!plan) throw new JourneyFailure('not_found');
  if (change.type === 'activate_plan') {
    if (!['draft','active'].includes(plan.state)) throw new JourneyFailure('invalid_transition');
    if(await planIsOutdated(client,userId,plan))throw new JourneyFailure('stale_plan');
    const count = (await client.query('SELECT count(*)::int AS n FROM personalization.personal_plan_items WHERE user_id=$1 AND plan_id=$2', [userId,change.planId])).rows[0]!.n;
    if (!count) throw new JourneyFailure('invalid_input');
    await client.query("UPDATE personalization.personal_plan_versions SET state='superseded' WHERE user_id=$1 AND state='active' AND plan_id<>$2", [userId,change.planId]);
    await client.query("UPDATE personalization.personal_plan_versions SET state='active' WHERE user_id=$1 AND plan_id=$2", [userId,change.planId]);
  } else await client.query("UPDATE personalization.personal_plan_versions SET state='cancelled' WHERE user_id=$1 AND plan_id=$2", [userId,change.planId]);
  return change.planId;
}
