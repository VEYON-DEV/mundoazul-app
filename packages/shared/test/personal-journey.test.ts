import { describe, expect, it } from 'vitest';
import { LETTER_ACTIVITY_IDS } from '../src/activities.js';
import { journeyChangeSchema, journeyWriteSchema, parseJourneySnapshot } from '../src/personal-journey.js';

const goal = { title: 'Usar mensajes con autonomía', description: '', priority: 1,
  milestones: [{ title: 'Practicar en el chat de prueba', activityId: 'mensaje' }] };
const snapshot = { revision: 0, factsRevision: 0, updatedAt: null, goals: [], plans: [], notes: [], assessments: [] };

describe('personal journey contract', () => {
  it('accepts an explicit goal draft with catalog activities', () => {
    expect(journeyChangeSchema.parse({ type: 'create_goal', goal })).toEqual({ type: 'create_goal', goal });
  });
  it('does not admit a diagnosis, arbitrary activity or an implicit activation field', () => {
    for (const value of [
      { type: 'create_goal', goal: { ...goal, diagnosis: 'inventada' } },
      { type: 'create_goal', goal: { ...goal, milestones: [{ title: 'Paso', activityId: 'inventada' }] } },
      // Mi prueba física es una prueba para encontrar la letra, no un paso de un objetivo.
      { type: 'create_goal', goal: { ...goal, milestones: [{ title: 'Paso', activityId: 'terapia' }] } },
      { type: 'create_goal', goal, active: true },
    ]) expect(journeyChangeSchema.safeParse(value).success).toBe(false);
  });
  it('accepts only user-report evidence in the manual progress command', () => {
    const progress = { type: 'record_progress', milestoneId: '10000000-0000-4000-8000-000000000001',
      outcome: 'completed', note: 'Lo practiqué con mi hija' };
    expect(journeyChangeSchema.safeParse(progress).success).toBe(true);
    expect(journeyChangeSchema.safeParse({ ...progress, evidence: 'screen_observation' }).success).toBe(false);
    expect(journeyChangeSchema.safeParse({ ...progress, activityLogId: 1 }).success).toBe(false);
  });
  it.each(LETTER_ACTIVITY_IDS)('keeps %s outside the personal plan activity contract', (activityId) => {
    const change = { type: 'create_goal', goal: { ...goal, milestones: [{ title: 'Práctica', activityId }] } };
    expect(journeyChangeSchema.safeParse(change).success).toBe(false);
  });
  it('bounds free text, hidden controls, a goal step count and plan horizon', () => {
    for (const change of [
      { type: 'create_goal', goal: { ...goal, title: 'x'.repeat(161) } },
      { type: 'create_goal', goal: { ...goal, title: 'Oculto\u202e' } },
      { type: 'create_goal', goal: { ...goal, milestones: Array.from({ length: 13 }, () => goal.milestones[0]) } },
      { type: 'propose_plan', startDate: '2026-02-31', days: 7 },
      { type: 'propose_plan', startDate: '2026-10-30', days: 8 },
      { type: 'save_note', title: 'Nota', body: 'x'.repeat(6001) },
    ]) expect(journeyChangeSchema.safeParse(change).success).toBe(false);
  });
  it('requires a bounded revision and UUID for a write', () => {
    const write = { operationId: '10000000-0000-4000-8000-000000000001', expectedRevision: 0,
      change: { type: 'create_goal', goal } };
    expect(journeyWriteSchema.safeParse(write).success).toBe(true);
    expect(journeyWriteSchema.safeParse({ ...write, expectedRevision: -1 }).success).toBe(false);
    expect(journeyWriteSchema.safeParse({ ...write, operationId: 'anterior' }).success).toBe(false);
  });
  it('keeps blank versus unavailable distinct and rejects unknown snapshot shapes', () => {
    expect(parseJourneySnapshot(snapshot)).toEqual(snapshot);
    expect(() => parseJourneySnapshot({ ...snapshot, revision: -1 })).toThrow();
    expect(() => parseJourneySnapshot({ ...snapshot, plans: null })).toThrow();
  });
});
