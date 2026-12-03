import { z } from 'zod';
import { assistantEventSchema } from './assistant.js';
import { screenHintSchema } from './screen-observation.js';

export const agentEventSchema = z.discriminatedUnion('type', [
  ...assistantEventSchema.options,
  screenHintSchema,
  z.object({ type: z.literal('turn'), turnId: z.uuid(), conversationId: z.uuid(), generation: z.number().int().positive(),
    runtimeDigest: z.string().regex(/^[a-f0-9]{64}$/).nullable(), created: z.boolean(),
    deliveryReceiptId: z.uuid().optional(), ephemeralScreen: z.literal(true).optional(),
    status: z.enum(['active', 'completed', 'superseded', 'cancelled', 'failed']) }).strict(),
]);
export type AgentEvent = z.infer<typeof agentEventSchema>;
