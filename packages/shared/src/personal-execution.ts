import { z } from 'zod';
import { ACTIVITY_IDS } from './activities.js';

export const planExecutionStartSchema=z.object({operationId:z.uuid(),itemId:z.uuid()}).strict();
export const planExecutionSchema=z.object({
  id:z.uuid(),planId:z.uuid(),planVersion:z.number().int().positive(),itemId:z.uuid(),activityId:z.enum(ACTIVITY_IDS),
  mode:z.enum(['standard','seated_upper_body']),factsRevision:z.number().int().nonnegative(),goalsRevision:z.number().int().nonnegative(),
  startedAt:z.iso.datetime(),expiresAt:z.iso.datetime(),
}).strict();
export type PlanExecution=z.infer<typeof planExecutionSchema>;
