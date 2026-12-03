import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  dailyChallenges,
  LETTER_ACTIVITY_IDS,
  LETTER_LESSON_IDS,
  goalProgress,
  limaDate,
  limaInstant,
  nextYearly,
  personalRoute,
  reminderSchedule,
  sphereOf,
  weekStart,
} from '../src/index.js';

describe('esferas', () => {
  it('despiertan con la primera energía y llegan a maestra al 100 %', () => {
    expect(sphereOf(0).state).toBe('dormida');
    expect(sphereOf(10).state).toBe('activa');
    expect(sphereOf(500).state).toBe('fortalecida');
    expect(sphereOf(1200).state).toBe('avanzada');
    expect(sphereOf(5000)).toMatchObject({ state: 'maestra', percent: 100 });
  });
});

describe('fechas de Lima', () => {
  it('usa la hora de Lima (UTC−5) para el día y los avisos', () => {
    expect(limaDate(new Date('2026-10-20T04:00:00Z'))).toBe('2026-10-19');
    expect(limaInstant('2026-10-20', '09:00').toISOString()).toBe('2026-10-20T14:00:00.000Z');
    expect(weekStart('2026-10-22')).toBe('2026-10-19');
    expect(nextYearly('1950-03-15', '2026-10-20')).toBe('2027-03-15');
    expect(nextYearly('1950-12-01', '2026-10-20')).toBe('2026-12-01');
  });
});

describe('recordatorios progresivos', () => {
  it('una cita avisa 3 días, 1 día y 2 horas antes con el mismo texto que dice tu personaje', () => {
    const cita = { id: '1', kind: 'cita', title: 'Control médico', date: '2026-11-10', time: '10:30' } as const;
    const plan = reminderSchedule(cita, '2026-10-20');
    expect(plan.map((p) => p.label)).toEqual(['3 días antes', '1 día antes', '2 horas antes']);
    expect(plan[2]!.at.toISOString()).toBe('2026-11-10T13:30:00.000Z');
    expect(plan[0]!.text).toContain('tres días');
    expect(plan[2]!.text).toContain('dos horas');
  });

  it('un cumpleaños avisa el mismo día', () => {
    const plan = reminderSchedule({ id: '2', kind: 'fecha', title: 'Cumpleaños de Rosa', date: '1960-12-01' }, '2026-10-20');
    expect(plan).toHaveLength(1);
    expect(plan[0]!.text).toContain('cumpleaños de Rosa');
  });
});

describe('desafíos y ruta', () => {
  it('la ruta pone primero lo que más cuesta y lo que la persona quiere lograr', () => {
    const route = personalRoute({ answers: { videollamada: 'aun', fraude: 'ayuda', caminar: 'solo' }, goals: ['citas'] });
    expect(route[0]).toBe('digital');
    expect(route).toContain('tiempo');
  });

  it('da 4 desafíos de islas distintas, siempre los mismos el mismo día', () => {
    const a = dailyChallenges('persona', '2026-10-20', ['digital'], true);
    expect(a).toHaveLength(4);
    expect(a).toContain('medicinas');
    expect(dailyChallenges('persona', '2026-10-20', ['digital'], true)).toEqual(a);
  });

  it('Mi prueba física es una prueba, no un desafío del día', () => {
    for (let d = 1; d <= 28; d++) for (const seed of ['ana', 'luis', 'rosa']) {
      expect(dailyChallenges(seed, `2026-11-${String(d).padStart(2, '0')}`, ['movimiento'], false)).not.toContain('terapia');
    }
  });

  it('nunca elige una actividad de letras por azar', () => {
    for (let day = 1; day <= 28; day++) for (const seed of ['ana', 'luis', 'rosa']) {
      const desafios = dailyChallenges(seed, `2026-11-${String(day).padStart(2, '0')}`, [], false);
      expect(desafios.some((id) => LETTER_ACTIVITY_IDS.some((letters) => letters === id))).toBe(false);
    }
  });

  it.each([{ answers: {}, goals: ['leer'] }, { answers: { 'leer-receta': 'ayuda' }, goals: [] }] as const)(
    'incluye la lección si la evaluación puso Letras en la ruta (%j)', ({ answers, goals }) => {
      const route = personalRoute({ answers, goals: [...goals] });
      expect(dailyChallenges('persona', '2026-11-28', route, false)).toContain('letras');
    },
  );

  it('incluye la lección por práctica reciente aunque haya cuatro islas preferidas', () => {
    const route = ['mente', 'digital', 'tiempo', 'vida'] as const;
    const challenges = dailyChallenges('persona', '2026-11-28', route, false, { practicedRecently: true, lessons: [] });
    expect(challenges).toEqual([...dailyChallenges('persona', '2026-11-28', route, false).slice(0, 3), 'letras']);
  });

  it('propone escribir cuando el currículo está completo', () => {
    const challenges = dailyChallenges('persona', '2026-11-28', ['conocimiento'], false,
      { practicedRecently: false, lessons: LETTER_LESSON_IDS });
    expect(challenges.find((id) => LETTER_ACTIVITY_IDS.some((letters) => letters === id))).toBe('escribir');
  });

  it('conserva la selección variable de foto familiar', () => {
    const chosen = new Set(Array.from({ length: 28 }, (_, n) => dailyChallenges('persona',
      `2026-11-${String(n + 1).padStart(2, '0')}`, ['digital'], false)[0]));
    expect(chosen.has('foto-familiar') && chosen.has('mensaje')).toBe(true);
  });

  it('cuenta días distintos o veces según la meta', () => {
    const log = [
      { activityId: 'rutina', date: '2026-10-19' },
      { activityId: 'caminata', date: '2026-10-19' },
      { activityId: 'rutina', date: '2026-10-20' },
    ];
    const enMovimiento = ACHIEVEMENTS.find((g) => g.id === 'siempre-en-movimiento')!;
    expect(goalProgress(enMovimiento, log)).toBe(2);
  });
});
