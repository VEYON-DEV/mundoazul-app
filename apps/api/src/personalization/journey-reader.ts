import type pg from 'pg';
import { parseJourneySnapshot, type JourneySnapshot, type PersonalMilestone, type MilestoneEntry,
  type PersonalGoal, type PersonalPlan, type PersonalPlanItem } from '@mundoazul/shared';
import { personalPlanDigest } from './plan-inputs.js';

const iso = (value: Date) => value.toISOString();

/** One transaction, owner-scoped rows only; callers hold the canonical person lock. */
export async function readJourney(client: pg.PoolClient, userId: string): Promise<JourneySnapshot> {
  const state = (await client.query('SELECT * FROM personalization.journey_state WHERE user_id=$1', [userId])).rows[0];
  const facts = (await client.query('SELECT revision FROM personalization.person_state WHERE user_id=$1', [userId])).rows[0];
  const goals = (await client.query('SELECT * FROM personalization.personal_goals WHERE user_id=$1 AND NOT deleted ORDER BY priority,created_at,goal_id', [userId])).rows;
  const milestones = (await client.query(`SELECT m.* FROM personalization.goal_milestones m
    JOIN personalization.personal_goals g USING(user_id,goal_id) WHERE m.user_id=$1 AND NOT m.deleted AND NOT g.deleted ORDER BY m.position`, [userId])).rows;
  const entries = (await client.query(`SELECT e.* FROM personalization.milestone_entries e
    JOIN personalization.goal_milestones m USING(user_id,milestone_id) JOIN personalization.personal_goals g USING(user_id,goal_id)
    WHERE e.user_id=$1 AND NOT m.deleted AND NOT g.deleted ORDER BY e.created_at DESC,e.entry_id DESC LIMIT 200`, [userId])).rows.reverse();
  const totals=(await client.query(`SELECT e.milestone_id,count(*)::int AS total,
    bool_or(e.retracted_at IS NULL AND(e.kind<>'activity_record' OR e.activity_log_id IS NOT NULL)) AS has_progress,
    bool_or(e.retracted_at IS NULL AND e.outcome='completed' AND(e.kind<>'activity_record' OR e.activity_log_id IS NOT NULL)) AS complete
    FROM personalization.milestone_entries e JOIN personalization.goal_milestones m USING(user_id,milestone_id)
    JOIN personalization.personal_goals g USING(user_id,goal_id)
    WHERE e.user_id=$1 AND NOT m.deleted AND NOT g.deleted GROUP BY e.milestone_id`,[userId])).rows;
  const entryTotals=new Map(totals.map(t=>[t.milestone_id,t]));
  const entryMap = new Map<string, MilestoneEntry[]>();
  for (const e of entries) {
    const list = entryMap.get(e.milestone_id) ?? [];
    list.push({ id: e.entry_id, milestoneId: e.milestone_id, kind: e.kind, outcome: e.outcome, note: e.note ?? '',
      createdAt: iso(e.created_at), retractedAt: e.retracted_at ? iso(e.retracted_at) : null, activityLogId: e.activity_log_id });
    entryMap.set(e.milestone_id, list);
  }
  const milestoneMap = new Map<string, PersonalMilestone[]>();
  for (const m of milestones) {
    const list = milestoneMap.get(m.goal_id) ?? [];
    const history = entryMap.get(m.milestone_id) ?? [];
    const total=entryTotals.get(m.milestone_id);
    const item: PersonalMilestone = { id: m.milestone_id, title: m.title, order: m.position, activityId: m.activity_id,
      state: total?.complete ? 'completed' : total?.has_progress ? 'in_progress' : 'pending', entries: history,
      entriesTotal:total?.total??0,entriesTruncated:(total?.total??0)>history.length };
    list.push(item); milestoneMap.set(m.goal_id, list);
  }
  const personalGoals: PersonalGoal[] = goals.map(g => ({ id: g.goal_id, alias: g.alias, revision: g.revision, title: g.title,
    description: g.description, priority: g.priority, state: g.state, createdAt: iso(g.created_at), updatedAt: iso(g.updated_at),
    milestones: milestoneMap.get(g.goal_id) ?? [] }));
  const planRows = (await client.query(`SELECT *,start_date::text AS canonical_start_date FROM personalization.personal_plan_versions WHERE user_id=$1
    ORDER BY (state='active') DESC,version DESC LIMIT 32`, [userId])).rows;
  const planIds = planRows.map(p => p.plan_id);
  const items = (await client.query(`SELECT i.*,i.day::text AS canonical_day,g.deleted AS goal_deleted,g.state AS goal_state,m.deleted AS milestone_deleted,
    (EXISTS(SELECT 1 FROM public.activity_log l WHERE l.user_id=i.user_id AND l.activity_id=i.activity_id AND l.day=i.day)
      OR EXISTS(SELECT 1 FROM personalization.activity_evidence e WHERE e.user_id=i.user_id AND e.activity_id=i.activity_id AND e.day=i.day)) AS recorded_complete
    FROM personalization.personal_plan_items i LEFT JOIN personalization.personal_goals g USING(user_id,goal_id)
    LEFT JOIN personalization.goal_milestones m ON m.user_id=i.user_id AND m.milestone_id=i.milestone_id
    WHERE i.user_id=$1 AND i.plan_id=ANY($2::uuid[]) ORDER BY i.day,i.position`, [userId, planIds])).rows;
  const planItems = new Map<string, PersonalPlanItem[]>();
  for (const i of items) {
    const list = planItems.get(i.plan_id) ?? [];
    const completed = i.recorded_complete;
    list.push({ id: i.item_id, date: i.canonical_day, order: i.position, goalId: i.goal_id, milestoneId: i.milestone_id,
      activityId: i.activity_id, minutes: i.minutes, mode: i.mode,
      state: i.goal_deleted || i.milestone_deleted || i.goal_state === 'paused' || i.goal_state === 'archived' ? 'unavailable' : completed ? 'completed' : 'pending' });
    planItems.set(i.plan_id, list);
  }
  const digest=planRows.some(p=>p.source_digest)?await personalPlanDigest(client,userId):null;
  const plans: PersonalPlan[] = planRows.map(p => ({ id: p.plan_id, version: p.version,state:p.state,
    outdated:['draft','active'].includes(p.state)&&(p.source_digest?p.source_digest!==digest:
      p.facts_revision!==(facts?.revision??0)||p.goals_revision!==(state?.goals_revision??0)),
    factsRevision: p.facts_revision, goalsRevision: p.goals_revision, rulesVersion: p.rules_version,
    startDate: p.canonical_start_date, days: p.days, createdAt: iso(p.created_at), warnings: p.warnings, items: planItems.get(p.plan_id) ?? [] }));
  const notes = (await client.query('SELECT * FROM personalization.notebook_notes WHERE user_id=$1 AND NOT deleted ORDER BY updated_at DESC,note_id', [userId])).rows;
  const assessments = (await client.query('SELECT * FROM personalization.assessment_submissions WHERE user_id=$1 ORDER BY submitted_at DESC,submission_id DESC LIMIT 100', [userId])).rows;
  return parseJourneySnapshot({ revision: state?.revision ?? 0, factsRevision: facts?.revision ?? 0,
    updatedAt: state ? iso(state.updated_at) : null, goals: personalGoals, plans,
    notes: notes.map(n => ({ id: n.note_id, alias: n.alias, revision: n.revision, title: n.title, body: n.body,
      createdAt: iso(n.created_at), updatedAt: iso(n.updated_at) })),
    assessments: assessments.map(a => ({ id: a.submission_id, instrument: a.instrument, version: a.instrument_version,
      submittedAt: iso(a.submitted_at), answers: a.answers, interests: a.interests, music: a.music, goals: a.goals })),
  });
}
