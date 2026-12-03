import { createHash } from 'node:crypto';
import type pg from 'pg';
import { readPersonalFacts } from './fact-reader.js';

/** Cosmetic text and draft goals are not planner inputs. Progress does not invalidate a running plan. */
export async function personalPlanDigest(client:pg.PoolClient,userId:string):Promise<string>{
  const facts=await readPersonalFacts(client,userId);
  const selected=['available_minutes','mobility','preferred_activities'].map(kind=>{
    const fact=facts.facts.find(f=>f.kind===kind);return {kind,value:fact?.value??null};
  });
  const goals=(await client.query(`SELECT g.goal_id,g.priority,m.milestone_id,m.activity_id FROM personalization.personal_goals g
    JOIN personalization.goal_milestones m USING(user_id,goal_id) WHERE g.user_id=$1 AND NOT g.deleted AND NOT m.deleted
    AND (g.state='active' OR g.state='completed' AND NOT g.completed_explicitly)
    ORDER BY g.priority,g.goal_id,m.position`,[userId])).rows;
  return createHash('sha256').update(JSON.stringify({facts:selected,goals})).digest('hex');
}
export async function planIsOutdated(client:pg.PoolClient,userId:string,plan:Record<string,unknown>):Promise<boolean>{
  if(plan.source_digest)return plan.source_digest!==await personalPlanDigest(client,userId);
  const state=(await client.query(`SELECT s.goals_revision,coalesce(f.revision,0) AS facts_revision FROM personalization.journey_state s
    LEFT JOIN personalization.person_state f USING(user_id) WHERE s.user_id=$1`,[userId])).rows[0];
  return plan.facts_revision!==(state?.facts_revision??0)||plan.goals_revision!==(state?.goals_revision??0);
}
