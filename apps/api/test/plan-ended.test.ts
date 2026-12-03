import { describe, expect, it } from 'vitest';
import { planEnded, planState } from '../src/personalization/agent-domain.js';

describe('un plan activo que ya pasó su último día', () => {
  const plan = { state: 'active', startDate: '2026-11-01', days: 7 }; // último día: 7 de noviembre

  it('sigue activo hasta su último día en Lima, incluido', () => {
    expect(planEnded(plan, '2026-11-07')).toBe(false);
    expect(planState(plan, '2026-11-07')).toBe('activo');
    expect(planEnded({ ...plan, days: 1 }, '2026-11-01')).toBe(false);
  });
  it('al día siguiente se le dice a tu personaje que terminó, con la fecha', () => {
    expect(planEnded(plan, '2026-11-08')).toBe(true);
    expect(planState(plan, '2026-11-13')).toBe('terminó el 7 de noviembre de 2026');
    expect(planState({ ...plan, days: 1 }, '2026-11-02')).toContain('1 de noviembre');
  });
  it('los demás estados se dicen como están', () => {
    expect(planState({ ...plan, state: 'paused' }, '2026-12-01')).toBe('en pausa');
    expect(planEnded({ ...plan, state: 'draft' }, '2026-12-01')).toBe(false);
  });
});
