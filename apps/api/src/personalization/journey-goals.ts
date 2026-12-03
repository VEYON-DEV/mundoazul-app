import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { JourneyChange, PersonalGoalState } from '@mundoazul/shared';
import { JourneyFailure } from './journey-failure.js';

const allowed: Record<PersonalGoalState, readonly PersonalGoalState[]> = {
  draft: ['active','archived'], active: ['paused','completed','archived'], paused: ['active','completed','archived'],
  completed: ['active','archived'], archived: ['draft','active'],
};
export async function retireJourneyReceipts(client: pg.PoolClient, userId: string, entityId: string) {
  await client.query('UPDATE personalization.journey_operations SET request_digest=NULL WHERE user_id=$1 AND entity_id=$2', [userId, entityId]);
}
async function goalHead(client: pg.PoolClient, userId: string, goalId: string) {
  const row = (await client.query('SELECT * FROM personalization.personal_goals WHERE user_id=$1 AND goal_id=$2 AND NOT deleted FOR UPDATE', [userId, goalId])).rows[0];
  if (!row) throw new JourneyFailure('not_found');
  return row;
}
export async function refreshGoalCompletion(client: pg.PoolClient, userId: string, goalId: string) {
  await client.query('SELECT personalization.refresh_goal_completion($1,$2)',[userId,goalId]);
}

/** Returns the owning goal ID; it binds erasure of receipts to the entire logical goal. */
export async function changeGoal(client: pg.PoolClient, userId: string, change: JourneyChange): Promise<string> {
  if(change.type==='edit_milestone'){
    const step=(await client.query(`SELECT m.goal_id FROM personalization.goal_milestones m JOIN personalization.personal_goals g USING(user_id,goal_id)
      WHERE m.user_id=$1 AND m.milestone_id=$2 AND NOT m.deleted AND NOT g.deleted`,[userId,change.milestoneId])).rows[0];
    if(!step)throw new JourneyFailure('not_found');
    await retireJourneyReceipts(client,userId,step.goal_id);
    await client.query('UPDATE personalization.goal_milestones SET title=$3 WHERE user_id=$1 AND milestone_id=$2',[userId,change.milestoneId,change.title]);
    await client.query('UPDATE personalization.personal_goals SET revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 AND goal_id=$2',[userId,step.goal_id]);
    return step.goal_id;
  }
  if (change.type === 'create_goal') {
    const count = (await client.query('SELECT count(*)::int AS n FROM personalization.personal_goals WHERE user_id=$1 AND NOT deleted', [userId])).rows[0]!.n;
    if (count >= 64) throw new JourneyFailure('capacity');
    const id = randomUUID();
    const sequence = (await client.query(`UPDATE personalization.journey_state SET alias_sequence=alias_sequence+1,
      goals_revision=goals_revision+1 WHERE user_id=$1 RETURNING alias_sequence`, [userId])).rows[0]!.alias_sequence;
    if (sequence > 999_999_999) throw new JourneyFailure('capacity');
    const { title, description, priority, milestones } = change.goal;
    await client.query(`INSERT INTO personalization.personal_goals(user_id,goal_id,alias,title,description,priority,state)
      VALUES($1,$2,$3,$4,$5,$6,'draft')`, [userId,id,`objetivo-${sequence}`,title,description,priority]);
    for (const [position, milestone] of milestones.entries()) await client.query(`INSERT INTO personalization.goal_milestones
      (user_id,milestone_id,goal_id,position,title,activity_id) VALUES($1,$2,$3,$4,$5,$6)`, [userId,randomUUID(),id,position,milestone.title,milestone.activityId]);
    return id;
  }
  if (change.type === 'record_progress' || change.type === 'retract_entry') {
    const step = change.type === 'record_progress'
      ? (await client.query(`SELECT m.* FROM personalization.goal_milestones m JOIN personalization.personal_goals g USING(user_id,goal_id)
          WHERE m.user_id=$1 AND m.milestone_id=$2 AND NOT m.deleted AND NOT g.deleted`, [userId, change.milestoneId])).rows[0]
      : (await client.query(`SELECT m.*,e.entry_id FROM personalization.milestone_entries e JOIN personalization.goal_milestones m USING(user_id,milestone_id)
          JOIN personalization.personal_goals g USING(user_id,goal_id) WHERE e.user_id=$1 AND e.entry_id=$2 AND NOT m.deleted AND NOT g.deleted`, [userId,change.entryId])).rows[0];
    if (!step) throw new JourneyFailure('not_found');
    if (change.type === 'record_progress') {
      const count = (await client.query('SELECT count(*)::int AS n FROM personalization.milestone_entries WHERE user_id=$1 AND milestone_id=$2', [userId,step.milestone_id])).rows[0]!.n;
      if (count >= 500) throw new JourneyFailure('capacity');
      await client.query(`INSERT INTO personalization.milestone_entries(user_id,entry_id,milestone_id,kind,outcome,note)
        VALUES($1,$2,$3,'self_report',$4,$5)`, [userId,randomUUID(),step.milestone_id,change.outcome,change.note]);
    } else {
      await retireJourneyReceipts(client,userId,step.goal_id);
      await client.query(`UPDATE personalization.milestone_entries SET note=NULL,retracted_at=coalesce(retracted_at,clock_timestamp())
        WHERE user_id=$1 AND entry_id=$2`, [userId,change.entryId]);
    }
    await refreshGoalCompletion(client,userId,step.goal_id);
    return step.goal_id;
  }
  if (!('goalId' in change)) throw new JourneyFailure('invalid_input');
  const head = await goalHead(client,userId,change.goalId);
  if (change.type === 'edit_goal') {
    await retireJourneyReceipts(client,userId,change.goalId);
    await client.query(`UPDATE personalization.personal_goals SET title=$3,description=$4,priority=$5,
      revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 AND goal_id=$2`, [userId,change.goalId,change.title,change.description,change.priority]);
  } else if (change.type === 'set_goal_state') {
    if(change.state===head.state)return change.goalId;
    if (change.state !== head.state && !allowed[head.state as PersonalGoalState].includes(change.state)) throw new JourneyFailure('invalid_transition');
    if(change.state==='active'&&['completed','archived'].includes(head.state)){
      const pending=await client.query(`SELECT 1 FROM personalization.goal_milestones m
        WHERE m.user_id=$1 AND m.goal_id=$2 AND NOT m.deleted AND NOT EXISTS(
          SELECT 1 FROM personalization.milestone_entries e WHERE e.user_id=m.user_id AND e.milestone_id=m.milestone_id
          AND e.retracted_at IS NULL AND e.outcome='completed' AND(e.kind<>'activity_record' OR e.activity_log_id IS NOT NULL)) LIMIT 1`,[userId,change.goalId]);
      if(!pending.rowCount)throw new JourneyFailure('completed_steps');
    }
    await client.query(`UPDATE personalization.personal_goals SET state=$3,completed_explicitly=($3='completed'),
      revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 AND goal_id=$2`, [userId,change.goalId,change.state]);
    await refreshGoalCompletion(client,userId,change.goalId);
  } else if (change.type === 'add_milestone') {
    const position = (await client.query('SELECT count(*)::int AS n FROM personalization.goal_milestones WHERE user_id=$1 AND goal_id=$2', [userId,change.goalId])).rows[0]!.n;
    if (position >= 12) throw new JourneyFailure('capacity');
    await client.query(`INSERT INTO personalization.goal_milestones(user_id,milestone_id,goal_id,position,title,activity_id)
      VALUES($1,$2,$3,$4,$5,$6)`, [userId,randomUUID(),change.goalId,position,change.milestone.title,change.milestone.activityId]);
    await client.query(`UPDATE personalization.personal_goals SET revision=revision+1,updated_at=clock_timestamp()
      WHERE user_id=$1 AND goal_id=$2`, [userId,change.goalId]);
    if(head.state==='completed')await client.query('UPDATE personalization.personal_goals SET completed_explicitly=false WHERE user_id=$1 AND goal_id=$2',[userId,change.goalId]);
    await refreshGoalCompletion(client,userId,change.goalId);
  } else if (change.type === 'delete_goal') {
    await retireJourneyReceipts(client,userId,change.goalId);
    await client.query(`UPDATE personalization.milestone_entries e SET note=NULL,retracted_at=coalesce(retracted_at,clock_timestamp())
      FROM personalization.goal_milestones m WHERE e.user_id=$1 AND m.user_id=e.user_id AND m.milestone_id=e.milestone_id AND m.goal_id=$2`, [userId,change.goalId]);
    await client.query('UPDATE personalization.goal_milestones SET title=NULL,deleted=true WHERE user_id=$1 AND goal_id=$2', [userId,change.goalId]);
    await client.query(`UPDATE personalization.personal_goals SET title=NULL,description=NULL,deleted=true,state='archived',
      revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 AND goal_id=$2`, [userId,change.goalId]);
  } else throw new JourneyFailure('invalid_input');
  await client.query('UPDATE personalization.journey_state SET goals_revision=goals_revision+1 WHERE user_id=$1', [userId]);
  return change.goalId;
}
