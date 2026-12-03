import { z } from 'zod';
import { PRACTICE_ACTIVITY_IDS } from './activities.js';
import { personalOperationSchema } from './personal-facts.js';

const hidden = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u;
const text = (max: number, empty = false) => z.string().trim().min(empty ? 0 : 1).max(max).refine(value => !hidden.test(value));
const revision = z.number().int().min(0).max(2_000_000_000);
const alias = z.string().regex(/^[a-z]+-[1-9][0-9]{0,8}$/);
const time = z.iso.datetime();
export const NOTEBOOK_PAGES = ['today', 'facts', 'goals', 'notes'] as const;
export type NotebookPage = typeof NOTEBOOK_PAGES[number];
export const GOAL_STATES = ['draft', 'active', 'paused', 'completed', 'archived'] as const;
export type PersonalGoalState = typeof GOAL_STATES[number];
export const milestoneInputSchema = z.object({
  title: text(160), activityId: z.enum(PRACTICE_ACTIVITY_IDS).nullable().default(null),
}).strict();
export const goalInputSchema = z.object({
  title: text(160), description: text(1200, true).default(''), priority: z.number().int().min(1).max(3).default(2),
  milestones: z.array(milestoneInputSchema).min(1).max(12),
}).strict();

/** Manual progress is a declaration. Recorded activities enter through the canonical activity transaction. */
export const journeyChangeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('create_goal'), goal: goalInputSchema }).strict(),
  z.object({ type: z.literal('edit_goal'), goalId: z.uuid(), title: text(160), description: text(1200, true),
    priority: z.number().int().min(1).max(3) }).strict(),
  z.object({ type: z.literal('set_goal_state'), goalId: z.uuid(), state: z.enum(GOAL_STATES) }).strict(),
  z.object({ type: z.literal('delete_goal'), goalId: z.uuid() }).strict(),
  z.object({ type: z.literal('add_milestone'), goalId: z.uuid(), milestone: milestoneInputSchema }).strict(),
  z.object({ type: z.literal('edit_milestone'), milestoneId:z.uuid(),title:text(160) }).strict(),
  z.object({ type: z.literal('record_progress'), milestoneId: z.uuid(), outcome: z.enum(['progress', 'completed']),
    note: text(1200, true).default('') }).strict(),
  z.object({ type: z.literal('retract_entry'), entryId: z.uuid() }).strict(),
  z.object({ type: z.literal('propose_plan'), startDate: z.iso.date(), days: z.number().int().min(1).max(7) }).strict(),
  z.object({ type: z.literal('activate_plan'), planId: z.uuid() }).strict(),
  z.object({ type: z.literal('cancel_plan'), planId: z.uuid() }).strict(),
  z.object({ type: z.literal('save_note'), noteId: z.uuid().optional(), title: text(160), body: text(6000) }).strict(),
  z.object({ type: z.literal('delete_note'), noteId: z.uuid() }).strict(),
]);
export type JourneyChange = z.infer<typeof journeyChangeSchema>;
export type PersonalGoalInput = z.infer<typeof goalInputSchema>;
export const journeyWriteSchema = personalOperationSchema.extend({ change: journeyChangeSchema }).strict();
export type JourneyWrite = z.infer<typeof journeyWriteSchema>;

const entrySchema = z.object({
  id: z.uuid(), milestoneId: z.uuid(), kind: z.enum(['self_report', 'activity_record', 'screen_observation']),
  outcome: z.enum(['progress', 'completed']), note: text(1200, true), createdAt: time,
  retractedAt: time.nullable(), activityLogId: z.uuid().nullable(),
}).strict();
export type MilestoneEntry = z.infer<typeof entrySchema>;
export const milestoneHistorySchema=z.object({milestoneId:z.uuid(),entries:z.array(entrySchema).max(50),
  nextCursor:z.string().max(160).nullable()}).strict();
export type MilestoneHistory=z.infer<typeof milestoneHistorySchema>;
const milestoneSchema = z.object({
  id: z.uuid(), title: text(160), order: z.number().int().min(0).max(11), activityId: z.enum(PRACTICE_ACTIVITY_IDS).nullable(),
  state: z.enum(['pending', 'in_progress', 'completed']), entries: z.array(entrySchema).max(500),
  entriesTotal:z.number().int().nonnegative().optional(),entriesTruncated:z.boolean().optional(),
}).strict();
export type PersonalMilestone = z.infer<typeof milestoneSchema>;
const goalSchema = z.object({
  id: z.uuid(), alias, revision, title: text(160), description: text(1200, true), priority: z.number().int().min(1).max(3),
  state: z.enum(GOAL_STATES), createdAt: time, updatedAt: time, milestones: z.array(milestoneSchema).min(1).max(12),
}).strict();
export type PersonalGoal = z.infer<typeof goalSchema>;
const planItemSchema = z.object({
  id: z.uuid(), date: z.iso.date(), order: z.number().int().nonnegative(), goalId: z.uuid().nullable(),
  milestoneId: z.uuid().nullable(), activityId: z.enum(PRACTICE_ACTIVITY_IDS), minutes: z.number().int().min(1).max(60),
  mode: z.enum(['standard', 'seated_upper_body']), state: z.enum(['pending', 'completed', 'unavailable']),
}).strict();
export type PersonalPlanItem = z.infer<typeof planItemSchema>;
const planSchema = z.object({
  id: z.uuid(), version: z.number().int().positive(), state: z.enum(['draft', 'active', 'superseded', 'cancelled', 'stale']),
  outdated:z.boolean().optional(),
  factsRevision: revision, goalsRevision: revision, rulesVersion: z.literal('personal-plan-1'),
  startDate: z.iso.date(), days: z.number().int().min(1).max(7), createdAt: time,
  items: z.array(planItemSchema).max(84), warnings: z.array(text(240)).max(12),
}).strict();
export type PersonalPlan = z.infer<typeof planSchema>;
const noteSchema = z.object({
  id: z.uuid(), alias, revision, title: text(160), body: text(6000), createdAt: time, updatedAt: time,
}).strict();
export type NotebookNote = z.infer<typeof noteSchema>;
const assessmentSchema = z.object({
  id: z.uuid(), instrument: z.literal('mundoazul-initial'), version: z.literal('1'),
  submittedAt: time, answers: z.record(z.string(), z.string()), interests: z.array(z.string()).max(20),
  music: z.array(z.string()).max(20), goals: z.array(z.string()).max(20),
}).strict();
export type AssessmentSubmission = z.infer<typeof assessmentSchema>;
export const journeySnapshotSchema = z.object({
  revision, factsRevision: revision, updatedAt: time.nullable(), goals: z.array(goalSchema).max(128),
  plans: z.array(planSchema).max(32), notes: z.array(noteSchema).max(200), assessments: z.array(assessmentSchema).max(100),
}).strict();
export type JourneySnapshot = z.infer<typeof journeySnapshotSchema>;
export interface JourneyResult { applied: boolean; snapshot: JourneySnapshot }
export const parseJourneySnapshot = (raw: unknown): JourneySnapshot => journeySnapshotSchema.parse(raw);
export function parseJourneyResult(raw: unknown): JourneyResult {
  const result = z.object({ applied: z.boolean(), snapshot: journeySnapshotSchema }).strict().parse(raw);
  return result;
}
