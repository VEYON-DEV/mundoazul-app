import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { addDays, dailyChallenges, LETTER_ACTIVITY_IDS, LETTER_LESSON_IDS, limaDate, type ActivityId } from '@mundoazul/shared';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../src/auth/auth.js';
import { asUser, type Tx } from '../src/db/as-user.js';
import type { Db } from '../src/db/client.js';
import { activityLog, user } from '../src/db/schema.js';
import type { AgendaService } from '../src/juego/agenda.service.js';
import { JuegoController } from '../src/juego/juego.controller.js';
import { JuegoService } from '../src/juego/juego.service.js';
import { completedLessons, practicedLettersRecently } from '../src/juego/letters-progress.js';
import { agentTestDatabase } from './agent-test-db.js';

describe('validación de la API de Letras antes de escribir', () => {
  const session = { user: { id: 'letters-unit' }, session: { id: 'letters-unit-session' } } as AuthSession;
  it.each([
    ['letras', { leccion: 'inventada' }, 'invalid_lesson', 'data.leccion'],
    ['letras', undefined, 'invalid_lesson', 'data.leccion'],
    ['escribir', { letras: '3' }, 'invalid_letter_count', 'data.letras'],
    ['mi-nombre', { letras: 3, nombre: 'Ana' }, 'invalid_letter_count', 'data.letras'],
    ['escribir', { letras: 10 ** 15 }, 'invalid_letter_count', '40'],
    ['mi-nombre', { letras: 41 }, 'invalid_letter_count', '40'],
    ['lee-y-elige', { aciertos: 4, rondas: 5, palabra: 'Ana' }, 'invalid_reading_counts', 'data.aciertos'],
    ['completa-palabra', { aciertos: 6, rondas: 5 }, 'invalid_reading_counts', 'data.aciertos'],
  ] as const)('%s rechaza %j con una corrección para el cliente', (id, data, code, field) => {
    const transaction = vi.fn();
    const controller = new JuegoController(new JuegoService({ transaction } as unknown as Db), {} as AgendaService);
    let failure: unknown;
    try { controller.complete(session, id, { data }); } catch (error) { failure = error; }
    expect(failure).toBeInstanceOf(BadRequestException);
    const rejected = failure as BadRequestException;
    expect(rejected.getStatus()).toBe(400);
    expect(rejected.getResponse()).toMatchObject({ code, message: expect.stringContaining(field) });
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('consultas del historial de Letras', () => {
  const day = '2026-11-28';
  const capture = () => {
    const query = vi.fn<(config: { text: string }, params: unknown[]) => Promise<{ rows: unknown[] }>>()
      .mockResolvedValue({ rows: [] });
    const db = drizzle({ client: { query } as unknown as Pool }) as unknown as Db;
    return { db, tx: db as unknown as Tx, query };
  };

  it('busca práctica desde hace 14 días y excluye hoy', async () => {
    const { tx, query } = capture();
    await practicedLettersRecently(tx, 'lectora', day);
    const [{ text }, params] = query.mock.calls[0]!;
    expect(text).toMatch(/"day" >= \$\d+ and "activity_log"\."day" < \$\d+/);
    expect(params.slice(-3, -1)).toEqual(['2026-11-14', day]);
  });

  it('para Hoy cuenta lecciones anteriores y para Progreso también las de hoy', async () => {
    const { tx, query } = capture();
    await completedLessons(tx, 'lectora', day);
    await completedLessons(tx, 'lectora');
    const [[historical, params], [progress]] = query.mock.calls;
    expect(historical!.text).toMatch(/"day" < \$\d+/);
    expect(params).toContain(day);
    expect(progress!.text).not.toContain('"day"');
  });

  it('completar Letras fuera de la lista del día no reclama su bono', async () => {
    const { db, query } = capture();
    const id = 'lectora';
    const today = limaDate();
    const challenges = dailyChallenges(id, today, [], false);
    let inserted = false;
    query.mockImplementation(async ({ text }, params) => {
      if (text.startsWith('insert into "activity_log"')) inserted = true;
      if (text.startsWith('select "day" from "activity_log"')) {
        return { rows: inserted && text.includes('"day" <= ') ? [[today]] : [] };
      }
      if (text.includes('from "stats"') && text.endsWith('for update')) {
        return { rows: [[id, {}, 0, 0, null, new Date()]] };
      }
      if (text.startsWith('select "activity_id", "data", "counted"')) {
        return { rows: challenges.map((activityId) => [activityId, null, false]) };
      }
      if (text.startsWith('insert into "rewards"') && params.includes(`dia:${today}`)) {
        return { rows: [[`dia:${today}`]] };
      }
      return { rows: [] };
    });
    const result = await new JuegoService(db).complete(id, 'letras', { data: { leccion: 'vocales-1' } });
    expect(inserted).toBe(true);
    expect(result.bonusCredits).toBe(0);
    expect(query.mock.calls.some(([, params]) => params.includes(`dia:${today}`))).toBe(false);
  });
});

const database = agentTestDatabase();
describe.runIf(database)('Letras con el registro real de actividad', () => {
  const withPerson = async (run: (game: JuegoService, id: string) => Promise<void>) => {
    const id = `letters-${randomUUID()}`;
    await database!.db.insert(user).values({ id, name: 'Letras', email: `${id}@example.invalid` });
    try { await run(new JuegoService(database!.db), id); }
    finally { await database!.db.delete(user).where(eq(user.id, id)); }
  };
  const onlyLetters = async (game: JuegoService, id: string) => (await game.today(id)).challenges
    .filter(({ activityId }) => LETTER_ACTIVITY_IDS.some((letterId) => letterId === activityId))
    .map(({ activityId }) => activityId);
  const row = (id: string, activityId: ActivityId, day: string, data: Record<string, string | number> | null = null) =>
    ({ userId: id, activityId, day, island: 'conocimiento' as const, energy: 0, credits: 0, data, counted: false });
  const log = (id: string, daysAgo: number, activityId: ActivityId = 'mi-nombre') => asUser(database!.db, id, (tx) =>
    tx.insert(activityLog).values(row(id, activityId, addDays(limaDate(), -daysAgo), { letras: 1 })));
  beforeAll(async () => { await database!.migrate(); });
  afterAll(async () => { await database?.pool.end(); });

  it('ordena y deduplica las lecciones registradas aunque se exceda el tope de energía', () => withPerson(async (game, id) => {
    await game.complete(id, 'letras', { data: { leccion: 'p' } });
    await game.complete(id, 'letras', { data: { leccion: 'p' } });
    await game.complete(id, 'letras', { data: { leccion: 'vocales-1' } });
    expect((await game.progress(id)).lessons).toEqual(['vocales-1', 'p']);
  }));

  it('doneOnce incluye otras fechas y registros sin energía, por cuenta y sin duplicar', () => withPerson(async (game, id) => {
    const oldDay = addDays(limaDate(), -30);
    await withPerson(async (_otherGame, otherId) => {
      await log(otherId, 1, 'mi-nombre');
      await asUser(database!.db, id, (tx) => tx.insert(activityLog).values([
        row(id, 'escribir', oldDay), row(id, 'escribir', limaDate()),
        { ...row(id, 'agua', oldDay), island: 'vida' },
      ]));
      const progress = await game.progress(id);
      expect(progress.doneOnce).toEqual(['agua', 'escribir']);
      expect(progress.todayCounts).toEqual({});
    });
  }));

  it.each(['lee-y-elige', 'completa-palabra'] as const)('%s acredita 40 dos veces y registra también la repetición', (activityId) => withPerson(async (game, id) => {
    const today = (await game.today(id)).challenges;
    const input = { score: 60, data: { aciertos: 3, rondas: 5 } };
    const controller = new JuegoController(game, {} as AgendaService);
    const session = { user: { id }, session: {} } as AuthSession;
    for (const counted of [true, true, false]) {
      expect(await controller.complete(session, activityId, input)).toMatchObject({ island: 'conocimiento', counted, energy: counted ? 40 : 0 });
    }
    expect(await game.progress(id)).toMatchObject({ doneOnce: [activityId], todayCounts: { [activityId]: 2 } });
    expect((await game.today(id)).challenges).toEqual(today);
    const attempts = await asUser(database!.db, id, (tx) => tx.select().from(activityLog));
    expect(attempts).toHaveLength(3);
    expect(attempts.every(({ data, score }) => data?.aciertos === 3 && data?.rondas === 5 && score === 60)).toBe(true);
  }));

  it('sugiere la actividad por ruta declarada sin práctica previa', () => withPerson(async (game, id) => {
    await game.saveAssessment(id, { answers: {}, interests: [], music: [], goals: ['leer'] });
    expect(await onlyLetters(game, id)).toEqual(['letras']);
  }));

  it.each([13, 14])('cuenta Mi nombre de hace %i días para activar el desafío', (daysAgo) => withPerson(async (game, id) => {
    await log(id, daysAgo);
    expect(await onlyLetters(game, id)).toEqual(['letras']);
  }));

  it.each(['lee-y-elige', 'completa-palabra'] as const)('%s cuenta como práctica reciente de Letras', (activityId) => withPerson(async (game, id) => {
    await asUser(database!.db, id, (tx) => tx.insert(activityLog).values(
      row(id, activityId, addDays(limaDate(), -1), { aciertos: 5, rondas: 5 })));
    expect(await onlyLetters(game, id)).toEqual(['letras']);
  }));

  it('omite Letras si la práctica está fuera de los últimos 14 días calendario', () => withPerson(async (game, id) => {
    await log(id, 15, 'escribir');
    expect(await onlyLetters(game, id)).toEqual([]);
  }));

  it('al completar el currículo cambia el desafío a escribir', () => withPerson(async (game, id) => {
    const yesterday = addDays(limaDate(), -1);
    await asUser(database!.db, id, (tx) => tx.insert(activityLog).values(LETTER_LESSON_IDS.map((leccion) =>
      row(id, 'letras', yesterday, { leccion }))));
    expect(await onlyLetters(game, id)).toEqual(['escribir']);
  }));

  it('completar Letras sin desafío asignado conserva la lista y no reclama el bono', () => withPerson(async (game, id) => {
    const { date, challenges } = await game.today(id);
    expect(challenges.some(({ activityId }) => activityId === 'letras')).toBe(false);
    await asUser(database!.db, id, (tx) => tx.insert(activityLog).values(challenges.map(({ activityId }) =>
      row(id, activityId, date))));
    expect((await game.complete(id, 'letras', { data: { leccion: 'vocales-1' } })).bonusCredits).toBe(0);
    const after = await game.today(id);
    expect(after.challenges.map(({ activityId }) => activityId)).toEqual(challenges.map(({ activityId }) => activityId));
    expect(after.bonus).toBe(false);
  }));

  it('la lección final marca Letras como hecho hoy y cobra su bono sin cambiar la lista', () => withPerson(async (game, id) => {
    const day = limaDate();
    await asUser(database!.db, id, (tx) => tx.insert(activityLog).values(LETTER_LESSON_IDS.slice(0, -1).map((leccion) =>
      row(id, 'letras', addDays(day, -1), { leccion }))));
    const before = await game.today(id);
    expect(before.challenges).toContainEqual({ activityId: 'letras', done: false });
    await asUser(database!.db, id, (tx) => tx.insert(activityLog).values(before.challenges
      .filter(({ activityId }) => activityId !== 'letras').map(({ activityId }) => row(id, activityId, day))));
    const result = await game.complete(id, 'letras', { data: { leccion: LETTER_LESSON_IDS.at(-1)! } });
    const after = await game.today(id);
    expect(after.challenges).toEqual(before.challenges.map(({ activityId }) => ({ activityId, done: true })));
    expect(after.bonus).toBe(true);
    expect(result.bonusCredits).toBeGreaterThan(0);
    expect((await game.progress(id)).lessons).toEqual(LETTER_LESSON_IDS);
  }));
});
