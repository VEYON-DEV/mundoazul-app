import type { PersonalPlan } from '@mundoazul/shared';
import { describe, expect, it } from 'vitest';
import { planWarnings } from '../src/features/notebook/journey-catalog';
import { lastDay, rangeText, shortDate } from '../src/features/notebook/notebook-dates';

const plan = (warnings: string[]): PersonalPlan => ({
  id: '00000000-0000-4000-8000-000000000001', version: 2, state: 'active', factsRevision: 1, goalsRevision: 1,
  rulesVersion: 'personal-plan-1', startDate: '2026-10-31', days: 7, createdAt: '2026-10-31T10:00:00.000Z', items: [], warnings,
});

describe('fechas de un plan', () => {
  it('su último día y el rango que se lee', () => {
    expect(lastDay('2026-10-31', 7)).toBe('2026-11-06');
    expect(lastDay('2026-10-31', 1)).toBe('2026-10-31');
    expect(shortDate('2026-11-06')).toBe('6 de noviembre');
    expect(rangeText('2026-10-31', 7)).toBe('del 31 de octubre al 6 de noviembre');
  });
  it('un plan cuyo último día ya pasó se reconoce comparando con hoy', () => {
    expect(lastDay('2026-10-31', 7) < '2026-11-13').toBe(true);
    expect(lastDay('2026-11-11', 7) < '2026-11-13').toBe(false);
  });
});

describe('avisos de un plan', () => {
  it('el aviso largo guardado en planes viejos se lee en su versión corta', () => {
    const long = 'Los pasos que haces fuera de MundoAzul se registran como avances declarados; esta práctica no los completa.';
    expect(planWarnings(plan([long]))).toEqual(['Lo que haces fuera de la app, anótalo en Objetivos.']);
  });
  it('no repite un aviso ni cambia los demás', () => {
    const short = 'Lo que haces fuera de la app, anótalo en Objetivos.';
    const other = 'Usé 15 minutos como punto de partida; puedes ajustar el tiempo en Mi ficha.';
    const long = 'Los pasos que haces fuera de MundoAzul se registran como avances declarados; esta práctica no los completa.';
    expect(planWarnings(plan([long, short, other]))).toEqual([short, other]);
  });
});
