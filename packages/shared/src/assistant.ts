import { z } from 'zod';
import { ACTIVITY_IDS } from './activities.js';
import { ISLAND_IDS } from './islands.js';
import { NOTEBOOK_PAGES } from './personal-journey.js';

export const notebookTargetSchema=z.object({kind:z.literal('notebook'),page:z.enum(NOTEBOOK_PAGES),focusAlias:z.string().regex(/^[a-z]+-[1-9][0-9]{0,8}$/).optional(),
  step:z.number().int().min(1).max(12).optional()}).strict();
export const agentViewReceiptSchema=z.object({target:notebookTargetSchema,state:z.enum(['rendered','denied','stale']),
  viewRevision:z.number().int().nonnegative().max(2_000_000_000)}).strict();
export type AgentViewReceipt=z.infer<typeof agentViewReceiptSchema>;
/** Qué quiere hacer la persona en otra app, dicho para tu personaje («YouTube: buscar recetas»). */
export const COMPANION_GOAL_MAX = 200;
export const companionGoalSchema = z.string().trim().min(1).max(COMPANION_GOAL_MAX);
/** Encender Acompañarme para guiar en otra app. Solo llega a una app que declaró companionStart. */
export const companionTargetSchema = z.object({ kind: z.literal('companion'), goal: companionGoalSchema }).strict();
export const assistantTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('activity'), activityId: z.enum(ACTIVITY_IDS) }).strict(),
  z.object({ kind: z.literal('island'), islandId: z.enum(ISLAND_IDS) }).strict(),
  z.object({ kind: z.literal('screen'), screen: z.enum(['mundo', 'avance', 'yo']) }).strict(),
  notebookTargetSchema,
  companionTargetSchema,
]);
export type AssistantTarget = z.infer<typeof assistantTargetSchema>;

export const assistantHistorySchema = z.object({
  role: z.enum(['user', 'assistant']), text: z.string().trim().max(1600),
}).strict();

export const interruptionSchema = z.object({
  generated: z.string().max(1600),
  completedSpeech: z.string().max(1600),
  actions: z.array(assistantTargetSchema).max(4),
}).strict();

export const assistantRequestSchema = z.object({
  text: z.string().trim().min(1).max(500),
  history: z.array(assistantHistorySchema).max(8).default([]),
  interruption: interruptionSchema.optional(),
  screen: z.string().max(120).optional(),
}).strict();
export type AssistantRequest = z.infer<typeof assistantRequestSchema>;
export type AssistantInterruption = z.infer<typeof interruptionSchema>;

/**
 * Acompañarme: abrir en el celular la app que la persona nombró, o su página de Play Store (store). Solo llega a
 * una app que declaró appLaunch en un turno de Acompañarme; el celular resuelve el nombre y responde con un recibo.
 */
export const APP_NAME_MAX = 40;
export const appOpenEventSchema = z.object({ type: z.literal('app_open'), id: z.uuid(),
  app: z.string().trim().min(1).max(APP_NAME_MAX), store: z.boolean() }).strict();
export type AppOpenEvent = z.infer<typeof appOpenEventSchema>;
/** Qué hizo Android de verdad. visible: si la guía en la pantalla vio esa app delante; null si no puede saberlo. */
export const appOpenReceiptSchema = z.object({
  status: z.enum(['opened', 'store_page', 'store_search', 'not_installed', 'ambiguous', 'invalid', 'unavailable']),
  label: z.string().trim().min(1).max(80).optional(), names: z.array(z.string().trim().min(1).max(80)).max(5).optional(),
  visible: z.boolean().nullable().optional() }).strict();
export type AppOpenReceipt = z.infer<typeof appOpenReceiptSchema>;

export const assistantEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), delta: z.string().max(2000) }).strict(),
  z.object({ type: z.literal('action'), id: z.string().max(120), target: assistantTargetSchema }).strict(),
  appOpenEventSchema,
  z.object({ type: z.literal('done') }).strict(),
  z.object({ type: z.literal('error'), message: z.string().max(200) }).strict(),
]);
export type AssistantEvent = z.infer<typeof assistantEventSchema>;
