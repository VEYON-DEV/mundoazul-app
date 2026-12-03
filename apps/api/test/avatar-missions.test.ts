import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { activityById } from '@mundoazul/shared';
import type { AgentTurn } from '../src/agent-runtime/conversation/ports.js';
import { describeMission, missionDueAt, missionProblem, missionsSummary } from '../src/juego/avatar-missions.js';
import { JuegoService } from '../src/juego/juego.service.js';
import { AgentPersonalDomain } from '../src/personalization/agent-domain.js';
import { agentTestDatabase } from './agent-test-db.js';

describe('misiones de tu personaje, sin base de datos', () => {
  it('el plazo termina al final del último día en Lima', () => {
    const now = new Date('2026-11-13T07:00:00Z'); // vie 13 nov, 2:00 en Lima
    expect(missionDueAt(1, now).toISOString()).toBe('2026-11-14T04:59:59.999Z');
    expect(missionDueAt(7, now).toISOString()).toBe('2026-11-20T04:59:59.999Z');
  });
  it('se describe con los nombres del catálogo, la meta y el plazo', () => {
    const text = describeMission({ activities: ['caminata', 'rutina'], count: 'dias', target: 3, dueAt: new Date('2026-11-20T04:59:59.999Z') });
    expect(text).toBe(`Haz ${activityById('caminata')!.title} o ${activityById('rutina')!.title} en 3 días distintos hasta el jueves 19 de noviembre.`);
    expect(describeMission({ activities: ['agua'], count: 'veces', target: 1, dueAt: new Date('2026-11-14T04:59:59.999Z') }))
      .toContain('1 vez hasta el viernes 13 de noviembre');
  });
  it('una meta que no cabe en el plazo devuelve un error corregible, sin efectos', () => {
    expect(missionProblem({ title: 'x', activities: ['caminata'], count: 'dias', target: 5, days: 3, credits: 10 }))
      .toBe('No la creé: 5 días distintos no caben en un plazo de 3 días. Ajusta la meta o el plazo.');
    expect(missionProblem({ title: 'x', activities: ['caminata'], count: 'veces', target: 5, days: 1, credits: 10 })).toBeNull();
    expect(missionsSummary([])).toBe('Todavía no hay misiones con la persona.');
  });
  it('una de charla se describe por lo que hay que conversar', () => {
    expect(describeMission({ activities: [], count: 'veces', target: 1, dueAt: new Date('2026-11-14T04:59:59.999Z'), task: 'Cantarme una canción de tu juventud.' }))
      .toBe('Cantarme una canción de tu juventud. Se cumple conversando con tu personaje, hasta el viernes 13 de noviembre.');
  });
});

const database = agentTestDatabase(), person = { userId: 'mission-person', sessionId: 'mission-session' };
describe.runIf(database)('misiones de tu personaje con PostgreSQL real', () => {
  const pool = database?.pool!, game = new JuegoService(database?.db!), domain = new AgentPersonalDomain(pool);
  const turn = { id: randomUUID() } as AgentTurn;
  beforeAll(async () => {
    await database!.migrate();
    await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING', [person.userId, 'mission@example.invalid']);
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE public.activity_log,public.stats,public.rewards,public.avatar_missions CASCADE');
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [person.sessionId, person.userId]);
  });
  afterAll(async () => { await pool.end(); });
  const mission = { title: 'Moverme 2 veces', activities: ['caminata', 'rutina'] as const, count: 'veces' as const, target: 2, days: 7, credits: 50_000 };

  it('crea una vez por llamada, se ve en Misiones y acredita su Energía Azul una sola vez al cumplirse', async () => {
    const created = await domain.createMission(person, turn, 'call-1', { ...mission, activities: [...mission.activities] });
    expect(created).toContain('Creé la misión mision-1 «Moverme 2 veces»');
    expect(created).toContain('50000 de Energía Azul');
    expect(await domain.createMission(person, turn, 'call-1', { ...mission, activities: [...mission.activities] })).toContain('Este pedido ya fue atendido: es mision-1');
    expect((await game.progress(person.userId)).missions[0]).toMatchObject({ id: 'ia-1', title: 'Moverme 2 veces', progress: 0, done: false, credits: 50_000 });

    const first = await game.complete(person.userId, 'caminata', {}, person.sessionId);
    expect(first.bonusCredits).toBe(0);
    const second = await game.complete(person.userId, 'rutina', {}, person.sessionId);
    expect(second.bonusCredits).toBeGreaterThanOrEqual(50_000);
    expect(second.bonusReason).toBe('¡Cumpliste la misión de tu personaje: Moverme 2 veces!');
    const third = await game.complete(person.userId, 'agua', {}, person.sessionId);
    expect(third.bonusCredits === 0 || !third.bonusReason?.includes('Moverme')).toBe(true);

    const progress = await game.progress(person.userId);
    expect(progress.missions[0]).toMatchObject({ id: 'ia-1', progress: 2, done: true, goal: '¡Cumplida! Te dio 50000 de Energía Azul.' });
    expect(progress.credits).toBeGreaterThanOrEqual(50_000);
    expect((await pool.query("SELECT count(*)::int AS n FROM public.rewards WHERE key LIKE 'ia:%'")).rows[0].n).toBe(1);
    expect(await game.missionsSummary(person.userId)).toBe('Misiones que creaste con la persona: mision-1 «Moverme 2 veces», cumplida (dio 50000 de Energía Azul).');
  });

  it('solo cuenta lo hecho después de crearla, y una cancelada ya no paga', async () => {
    await game.complete(person.userId, 'caminata', {}, person.sessionId);
    await domain.createMission(person, turn, 'call-2', { ...mission, activities: ['caminata'], target: 1 });
    expect((await game.progress(person.userId)).missions[0]).toMatchObject({ progress: 0, done: false });
    expect(await game.missionsSummary(person.userId)).toMatch(/mision-1 «Moverme 2 veces», 0 de 1 veces, hasta el .+, da 50000 de Energía Azul\.$/);
    expect(await domain.cancelMission(person, 'mision-1')).toBe('Cancelé la misión mision-1 «Moverme 2 veces». Ya no da Energía Azul.');
    expect(await domain.cancelMission(person, 'mision-1')).toBe('No la cancelé: mision-1 ya está cancelada.');
    expect(await domain.cancelMission(person, 'mision-9')).toContain('No encontré mision-9');
    expect((await game.progress(person.userId)).missions.some(m => m.id === 'ia-1')).toBe(false);
  });

  it('una de charla la cumple tu personaje: se ve en Misiones y acredita una sola vez', async () => {
    const talk = { title: 'La receta de la abuela', task: 'Contarme la receta del ají de gallina de tu mamá.', days: 3, credits: 700 };
    const created = await domain.createTalkMission(person, turn, 'call-4', talk);
    expect(created).toContain('Creé la misión de charla mision-1 «La receta de la abuela»');
    expect(await domain.createTalkMission(person, turn, 'call-4', talk)).toContain('Este pedido ya fue atendido: es mision-1');
    expect((await game.progress(person.userId)).missions[0]).toMatchObject({ id: 'ia-1', progress: 0, target: 1, done: false, activities: [] });
    expect(await game.missionsSummary(person.userId)).toContain('mision-1 «La receta de la abuela», de charla: Contarme la receta');
    // Hacer actividades no la cumple: la decide tu personaje.
    await game.complete(person.userId, 'caminata', {}, person.sessionId);
    expect((await game.progress(person.userId)).missions[0]).toMatchObject({ progress: 0, done: false });
    const before = (await game.progress(person.userId)).credits;

    expect(await domain.completeTalkMission(person, 'mision-1')).toBe('Cumplida mision-1 «La receta de la abuela»: se acreditaron 700 de Energía Azul. Ya se ve en Mis logros.');
    expect(await domain.completeTalkMission(person, 'mision-1')).toBe('No la cumplí: mision-1 ya está cumplida.');
    const after = await game.progress(person.userId);
    expect(after.credits).toBe(before + 700);
    expect(after.missions[0]).toMatchObject({ progress: 1, done: true, goal: '¡Cumplida! Te dio 700 de Energía Azul.' });
    expect((await pool.query("SELECT count(*)::int AS n FROM public.rewards WHERE key LIKE 'ia:%'")).rows[0].n).toBe(1);
  });

  it('cumplir_mision no cumple una de actividades ni una vencida', async () => {
    await domain.createMission(person, turn, 'call-5', { ...mission, activities: ['caminata'] });
    expect(await domain.completeTalkMission(person, 'mision-1')).toBe('No la cumplí: mision-1 se cumple sola cuando la persona hace sus actividades en la app.');
    await domain.createTalkMission(person, turn, 'call-6', { title: 'Tres cosas buenas', task: 'Decirme tres cosas buenas de tu día.', days: 1, credits: 100 });
    await pool.query("UPDATE public.avatar_missions SET due_at = now() - interval '1 minute' WHERE number = 2");
    expect(await domain.completeTalkMission(person, 'mision-2')).toMatch(/^No la cumplí: mision-2 venció el /);
    expect(await domain.completeTalkMission(person, 'mision-7')).toContain('No encontré mision-7');
    expect((await pool.query("SELECT count(*)::int AS n FROM public.rewards WHERE key LIKE 'ia:%'")).rows[0].n).toBe(0);
  });

  it('una meta imposible no crea nada', async () => {
    expect(await domain.createMission(person, turn, 'call-3', { ...mission, activities: ['caminata'], count: 'dias', target: 9, days: 3 }))
      .toContain('no caben en un plazo de 3 días');
    expect((await pool.query('SELECT count(*)::int AS n FROM public.avatar_missions')).rows[0].n).toBe(0);
  });
});
