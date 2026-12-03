import { describe, expect, it } from 'vitest';
import { buildPersonalPlan } from '../src/personal-plan.js';
import type { PersonalFactValue } from '../src/personal-facts.js';

const goal = { id: 'g1', priority: 1, state: 'active' as const,
  milestones: [{ id: 'm1', activityId: 'mensaje' as const, state: 'pending' as const }] };
const build = (facts: PersonalFactValue[] = [], goals = [goal]) => buildPersonalPlan({ facts, goals, startDate: '2026-10-30', days: 3 });

describe('deterministic personal plan from the published catalog', () => {
  it('prioritizes an active goal, stays within daily time and repeats identically', () => {
    const first = build([{ kind: 'available_minutes', value: 5 }]);
    expect(first).toEqual(build([{ kind: 'available_minutes', value: 5 }]));
    expect(first.items).toHaveLength(3);
    expect(first.items.every(i => i.activityId === 'mensaje' && i.goalId === 'g1' && i.minutes === 3)).toBe(true);
  });
  it('does not turn an external step into a completed simulation', () => {
    const result = buildPersonalPlan({ facts: [], goals: [{ ...goal, milestones: [{ id: 'm2', activityId: null, state: 'pending' }] }],
      startDate: '2026-10-30', days: 1 });
    expect(result.items.every(i => i.milestoneId === null && i.goalId === null)).toBe(true);
    expect(result.warnings.some(w => w.includes('fuera'))).toBe(true);
  });
  it('never schedules walking for seated or avoid-exercise declarations', () => {
    for (const mobility of ['seated_upper_body', 'avoid_exercise'] as const) {
      const result = buildPersonalPlan({ facts: [{ kind: 'mobility', value: mobility }], goals: [{ ...goal,
        milestones: [{ id: 'walk', activityId: 'caminata', state: 'pending' }] }], startDate: '2026-10-30', days: 1 });
      expect(result.items.some(i => i.activityId === 'caminata')).toBe(false);
    }
  });
  it('preserves the supported torso mode rather than inventing a routine or dose', () => {
    const result = buildPersonalPlan({ facts: [{ kind: 'mobility', value: 'seated_upper_body' }], goals: [{ ...goal,
      milestones: [{ id: 'routine', activityId: 'rutina', state: 'pending' }] }], startDate: '2026-10-30', days: 1 });
    expect(result.items).toMatchObject([{ activityId: 'rutina', mode: 'seated_upper_body', minutes: 12 }]);
  });
  it('does not consult clinical text or invent medication activities by default', () => {
    const baseline = build([], []);
    expect(build([{ kind: 'condition_reported', value: { name: 'Texto clínico ficticio' } }], [])).toEqual(baseline);
    expect(baseline.items.some(i => i.activityId === 'medicinas')).toBe(false);
    expect(JSON.stringify(baseline)).not.toContain('Texto clínico ficticio');
  });
});
