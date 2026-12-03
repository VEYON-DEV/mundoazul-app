import { z } from 'zod';
import { activityById, PRACTICE_ACTIVITY_IDS } from './activities.js';

const text = z.string().trim().min(1).max(200).refine(value => !/[\p{Cc}\p{Cf}]/u.test(value));
const reported = z.object({ name: text.describe('Nombre literal declarado por la persona, por ejemplo Penicilina.'), note: text.describe('Aclaración que la persona pidió anotar; omite si no la dio.').optional() }).strict();
/** Declared data only. No diagnosis, dosage, score or fact inferred from a photograph. */
export const personalFactValueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('allergy').describe('Alergia propia que pidió guardar.'), value: reported }).strict(),
  z.object({ kind: z.literal('condition_reported').describe('Condición de salud declarada; nunca un diagnóstico del agente.'), value: reported }).strict(),
  z.object({ kind: z.literal('medication_reported').describe('Medicina que dijo tomar; no prescribas ni inventes dosis.'), value: reported }).strict(),
  z.object({ kind: z.literal('mobility'), value: z.enum(['seated_upper_body', 'walking', 'avoid_exercise']).describe('seated_upper_body: prefiere torso y brazos; walking: prefiere caminar; avoid_exercise: prefiere evitar ejercicio. Solo preferencias declaradas.') }).strict(),
  z.object({ kind: z.literal('available_minutes'), value: z.number().int().min(5).max(60).describe('Minutos que dijo tener disponibles, de 5 a 60.') }).strict(),
  z.object({ kind: z.literal('preferred_activities'), value: z.array(z.enum(PRACTICE_ACTIVITY_IDS)).max(PRACTICE_ACTIVITY_IDS.length)
    .refine(values => new Set(values).size === values.length).describe(PRACTICE_ACTIVITY_IDS.map(id=>`${id}: ${activityById(id)!.title}`).join('; ')) }).strict(),
  z.object({ kind: z.literal('communication_preference'), value: z.enum(['voice', 'text', 'both']).describe('voice: por voz; text: por escrito; both: voz y texto. Debe ser su preferencia declarada.') }).strict(),
]);
export type PersonalFactValue = z.infer<typeof personalFactValueSchema>;
export type PersonalFactKind = PersonalFactValue['kind'];
export const PERSONAL_FACT_LABELS: Record<PersonalFactKind, string> = {
  allergy: 'Alergia que me contaste', condition_reported: 'Salud que me contaste', medication_reported: 'Medicina que me contaste',
  mobility: 'Cómo prefieres moverte', available_minutes: 'Tiempo disponible', preferred_activities: 'Actividades que te gustan',
  communication_preference: 'Cómo prefieres conversar',
};
export const personalOperationSchema = z.object({ operationId: z.uuid(), expectedRevision: z.number().int().min(0).max(2_000_000_000) });
export const personalFactWriteSchema = personalOperationSchema.extend({
  factId: z.uuid().optional(), fact: personalFactValueSchema,
  source: z.discriminatedUnion('kind', [z.object({ kind: z.literal('manual') }).strict(),
    z.object({ kind: z.literal('conversation'), turnId: z.uuid() }).strict()]),
  authorization: z.enum(['explicit_request', 'confirmed_proposal']),
}).strict();
export const personalFactDeleteSchema = personalOperationSchema.extend({ factId: z.uuid() }).strict();
export type PersonalFactWrite = z.infer<typeof personalFactWriteSchema>;
export type PersonalFactDelete = z.infer<typeof personalFactDeleteSchema>;
export type PersonalFact = PersonalFactValue & { id: string; alias: string; revision: number; confirmedAt: string;
  source: { kind: 'manual' } | { kind: 'conversation'; turnId: string | null }; authorization: PersonalFactWrite['authorization'] };
export interface PersonalFactsSnapshot { revision: number; updatedAt: string | null; facts: PersonalFact[] }
export interface PersonalFactsResult { applied: boolean; snapshot: PersonalFactsSnapshot }

const snapshotEnvelope = z.object({ revision: z.number().int().nonnegative(), updatedAt: z.iso.datetime().nullable(),
  facts: z.array(z.object({ id: z.uuid(), alias: z.string().regex(/^[a-z]+-[1-9][0-9]{0,8}$/), revision: z.number().int().positive(),
    confirmedAt: z.iso.datetime(), kind: z.string(), value: z.unknown(), authorization: personalFactWriteSchema.shape.authorization,
    source: z.union([z.object({ kind: z.literal('manual') }).strict(), z.object({ kind: z.literal('conversation'), turnId: z.uuid().nullable() }).strict()]),
  }).strict()).max(128),
}).strict();
export function parsePersonalFactsSnapshot(raw: unknown): PersonalFactsSnapshot {
  const snapshot = snapshotEnvelope.parse(raw);
  return { ...snapshot, facts: snapshot.facts.map(row => {
    const { kind, value, ...metadata } = row;
    return { ...metadata, ...personalFactValueSchema.parse({ kind, value }) };
  }) };
}
export function parsePersonalFactsResult(raw: unknown): PersonalFactsResult {
  const result = z.object({ applied: z.boolean(), snapshot: z.unknown() }).strict().parse(raw);
  return { applied: result.applied, snapshot: parsePersonalFactsSnapshot(result.snapshot) };
}

/** Clinical content belongs to the ficha, never event logs or the TTS protocol. */
export function personalFactSummary(fact: PersonalFactValue): string {
  if (fact.kind === 'available_minutes') return `${fact.value} minutos`;
  if (fact.kind === 'preferred_activities') return fact.value.length ? fact.value.map(id => activityById(id)!.title).join(', ') : 'Sin actividades elegidas';
  if (fact.kind === 'mobility') return { seated_upper_body: 'Sentado, de torso hacia arriba', walking: 'Caminar a mi ritmo', avoid_exercise: 'Prefiero no hacer ejercicio' }[fact.value];
  if (fact.kind === 'communication_preference') return { voice: 'Por voz', text: 'Por escrito', both: 'Voz y texto' }[fact.value];
  return fact.value.name + (fact.value.note ? ` · ${fact.value.note}` : '');
}
