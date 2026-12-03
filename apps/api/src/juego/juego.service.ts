import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  ACHIEVEMENTS,
  ACTIVITY_IDS,
  type ActivityId,
  activityById,
  addDays,
  type Assessment,
  type CompleteActivityInput,
  type CompleteResponse,
  DAILY_BONUS,
  dailyChallenges,
  type DayCounter,
  type Goal,
  goalProgress,
  ISLANDS,
  type IslandId,
  limaDate,
  medicineDoses,
  personalRoute,
  type ProgressResponse,
  reminderNotices,
  SHOP,
  type ShopItemId,
  sphereOf,
  type TodayResponse,
  WEEKLY_MISSIONS,
  weekStart,
} from '@mundoazul/shared';
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { asUser, type Tx } from '../db/as-user.js';
import { asPersonTransaction } from '../db/person-transaction.js';
import type { Db } from '../db/client.js';
import { activityLog, assessments, avatarMissions, dayCounters, purchases, rewards, stats } from '../db/schema.js';
import { activeMissions, missionGoal, missionsSummary, visibleMissions, type MissionQuery } from './avatar-missions.js';
import { noticesSummary } from '../avisos/avatar-notices.js';
import { DB } from '../tokens.js';
import { completedLessons, practicedLettersRecently, validateLettersCompletion } from './letters-progress.js';
import { listReminders } from './agenda.service.js';
import { lockExecution,finishExecution } from '../personalization/execution-completion.js';

/**
 * Reglas del juego en el servidor: desafíos del día, Energía Azul, esferas,
 * bonos, misiones, logros y tienda. Las reglas en sí viven en
 * @mundoazul/shared (game.ts); aquí solo se leen y guardan datos.
 * Todo corre con asUser (Row Level Security) y pocas consultas por pedido.
 */
@Injectable()
export class JuegoService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private personTransaction<T>(userId: string,sessionId: string|undefined,action: (tx: Tx)=>Promise<T>): Promise<T> {
    return sessionId?asPersonTransaction(this.db,{userId,sessionId},action):asUser(this.db,userId,action);
  }

  today(userId: string): Promise<TodayResponse> {
    return asUser(this.db, userId, async (tx) => {
      const date = limaDate();
      const route = await routeOf(tx);
      const reminders = await listReminders(tx);
      const log = await tx
        .select({ activityId: activityLog.activityId, data: activityLog.data })
        .from(activityLog)
        .where(eq(activityLog.day, date));
      const counters = await tx.select({ key: dayCounters.key, value: dayCounters.value }).from(dayCounters).where(eq(dayCounters.day, date));
      const [bonus] = await tx.select({ key: rewards.key }).from(rewards).where(eq(rewards.key, `dia:${date}`));

      const done = new Set(log.map((l) => l.activityId));
      const taken = new Set(log.filter((l) => l.activityId === 'medicinas').map((l) => String(l.data?.dose)));
      const challenges = await challengesFor(tx, userId, date, route ?? [], reminders.some((r) => r.kind === 'medicina'));
      return {
        date,
        challenges: challenges.map((activityId) => ({ activityId, done: done.has(activityId) })),
        bonus: Boolean(bonus),
        notices: reminderNotices(reminders),
        doses: medicineDoses(reminders).map((d) => ({ ...d, taken: taken.has(d.id) })),
        needsAssessment: route === null,
        counters: Object.fromEntries(counters.map((c) => [c.key, c.value])),
      };
    });
  }

  progress(userId: string): Promise<ProgressResponse> {
    return asUser(this.db, userId, async (tx) => {
      const date = limaDate();
      const week = weekStart(date);
      const [st] = await tx.select().from(stats).where(eq(stats.userId, userId));
      const route = await routeOf(tx);
      const weekLog = await countedLogSince(tx, week);
      const totals = await achievementTotals(tx);
      const owned = await tx.select({ itemId: purchases.itemId }).from(purchases);
      const claimed = new Set((await tx.select({ key: rewards.key }).from(rewards)).map((r) => r.key));
      const fromAvatar = await visibleMissions(query(tx));
      const completions = await tx.selectDistinct({ activityId: activityLog.activityId })
        .from(activityLog).where(eq(activityLog.userId, userId));
      const done = new Set(completions.map(({ activityId }) => activityId));

      const energy = st?.energy ?? {};
      const spheres = Object.fromEntries(ISLANDS.map((i) => [i.id, sphereOf(energy[i.id] ?? 0)])) as ProgressResponse['spheres'];
      const todayCounts: ProgressResponse['todayCounts'] = {};
      for (const l of weekLog) if (l.date === date) todayCounts[l.activityId as ActivityId] = (todayCounts[l.activityId as ActivityId] ?? 0) + 1;
      const alive = st?.lastDay === date || st?.lastDay === addDays(date, -1);

      return {
        energy: Object.values(energy).reduce((a, b) => a + (b ?? 0), 0),
        credits: st?.credits ?? 0,
        streak: alive ? (st?.streak ?? 0) : 0,
        spheres,
        route: route ?? [],
        missions: [...fromAvatar.map(missionGoal), ...WEEKLY_MISSIONS.map((m) => {
          const progress = goalProgress(m, weekLog);
          return { ...m, progress, done: claimed.has(missionKey(m, week)) || progress >= m.target };
        })],
        achievements: ACHIEVEMENTS.map((g) => {
          const progress = Math.min(g.target, totals[g.id] ?? 0);
          return { ...g, progress, done: claimed.has(`logro:${g.id}`) || progress >= g.target };
        }),
        owned: owned.map((o) => o.itemId as ShopItemId),
        todayCounts,
        doneOnce: ACTIVITY_IDS.filter((id) => done.has(id)),
        lessons: await completedLessons(tx, userId),
      };
    });
  }

  /** Las misiones de tu personaje para el contexto del turno; vacío si no hay. */
  /** Para el contexto del turno: si su celular recibe avisos y los que programó tu personaje. */
  noticesSummary(userId: string): Promise<string> {
    return asUser(this.db, userId, async (tx) => noticesSummary(query(tx)));
  }
  missionsSummary(userId: string): Promise<string> {
    return asUser(this.db, userId, async (tx) => missionsSummary(await visibleMissions(query(tx))));
  }

  complete(userId: string, id: string, input: CompleteActivityInput, sessionId?: string): Promise<CompleteResponse> {
    const activity = activityById(id);
    if (!activity) throw new NotFoundException('Esa actividad no existe.');
    validateLettersCompletion(activity.id, input.data);
    return this.personTransaction(userId,sessionId,async (tx) => {
      const execution=await lockExecution(tx,userId,sessionId,id,input);
      if(execution?.previous)return execution.previous;
      const date = limaDate();
      const st = await lockStats(tx, userId);
      const todays = await tx
        .select({ activityId: activityLog.activityId, data: activityLog.data, counted: activityLog.counted })
        .from(activityLog)
        .where(eq(activityLog.day, date));

      // Suma energía hasta el máximo del día; la misma toma de medicina no se cuenta dos veces.
      const dose = input.data?.dose;
      const repeatedDose = dose !== undefined && todays.some((l) => l.activityId === 'medicinas' && l.data?.dose === dose);
      const counted = !repeatedDose && todays.filter((l) => l.activityId === activity.id && l.counted).length < activity.dailyCap;
      const energy = counted ? activity.energy : 0;
      await tx.insert(activityLog).values({
        userId,
        activityId: activity.id,
        island: activity.island,
        day: date,
        energy,
        credits: energy,
        score: input.score === undefined ? null : Math.round(input.score),
        data: input.data ?? null,
        counted,
      });

      const before = sphereOf(st.energy[activity.island] ?? 0);
      const energyMap = { ...st.energy, [activity.island]: (st.energy[activity.island] ?? 0) + energy };
      let bonusCredits = 0;
      let bonusReason: string | null = null;
      const claim = async (key: string, credits: number, reason: string) => {
        const inserted = await tx.insert(rewards).values({ userId, key, credits }).onConflictDoNothing().returning({ key: rewards.key });
        if (inserted.length === 0) return;
        bonusCredits += credits;
        bonusReason ??= reason;
      };

      if (counted) {
        // Misiones de tu personaje que esta actividad cumple (su anuncio va primero en el resultado).
        for (const m of await activeMissions(query(tx))) {
          if (!m.activities.includes(activity.id) || m.progress < m.target) continue;
          await claim(`ia:${m.id}`, m.credits, `¡Cumpliste la misión de tu personaje: ${m.title}!`);
          await tx.update(avatarMissions).set({ state: 'completed', completedAt: new Date() }).where(eq(avatarMissions.id, m.id));
        }

        // Bono por completar todos los desafíos de hoy.
        const route = (await routeOf(tx)) ?? [];
        const reminders = await listReminders(tx);
        const challenges = await challengesFor(tx, userId, date, route, reminders.some((r) => r.kind === 'medicina'));
        const doneToday = new Set([...todays.map((t) => t.activityId), activity.id]);
        if (challenges.includes(activity.id) && challenges.every((c) => doneToday.has(c))) {
          await claim(`dia:${date}`, DAILY_BONUS, '¡Completaste todos los desafíos de hoy!');
        }

        // Misiones de la semana y grandes logros que tocan esta actividad.
        const week = weekStart(date);
        const weekLog = [...(await countedLogSince(tx, week)), { activityId: activity.id, date }];
        for (const m of WEEKLY_MISSIONS) {
          if (m.activities.includes(activity.id) && goalProgress(m, weekLog) >= m.target) await claim(missionKey(m, week), m.credits, `¡Misión cumplida: ${m.title}!`);
        }
        const relevant = ACHIEVEMENTS.filter((g) => g.activities.includes(activity.id));
        if (relevant.length > 0) {
          const totals = await achievementTotals(tx, relevant);
          for (const g of relevant) if ((totals[g.id] ?? 0) >= g.target) await claim(`logro:${g.id}`, g.credits, `¡Gran logro: ${g.title}!`);
        }
      }

      const streak = st.lastDay === date ? st.streak : st.lastDay === addDays(date, -1) ? st.streak + 1 : 1;
      await tx
        .update(stats)
        .set({ energy: energyMap, credits: st.credits + energy + bonusCredits, streak, lastDay: date })
        .where(eq(stats.userId, userId));

      const response:CompleteResponse = {
        island: activity.island,
        energy,
        credits: energy,
        bonusCredits,
        bonusReason,
        before,
        after: sphereOf(energyMap[activity.island] ?? 0),
        counted,
      };
      await finishExecution(tx,userId,execution,response);
      return response;
    });
  }

  setCounter(userId: string, key: DayCounter, value: number): Promise<void> {
    return asUser(this.db, userId, async (tx) => {
      await tx
        .insert(dayCounters)
        .values({ userId, day: limaDate(), key, value })
        .onConflictDoUpdate({ target: [dayCounters.userId, dayCounters.day, dayCounters.key], set: { value } });
    });
  }

  saveAssessment(userId: string, input: Assessment, sessionId?: string): Promise<void> {
    const {operationId,...assessment}=input;
    if(operationId&&!sessionId)throw new UnauthorizedException('Vuelve a entrar antes de guardar la evaluación.');
    const values = {...assessment,route:personalRoute(assessment),lastOperationId:operationId??null,updatedAt:new Date()};
    return this.personTransaction(userId,sessionId,async (tx) => {
      if (operationId) {
        const previous=await tx.execute(sql`SELECT answers=${JSON.stringify(assessment.answers)}::jsonb
          AND interests=${JSON.stringify(assessment.interests)}::jsonb AND music=${JSON.stringify(assessment.music)}::jsonb
          AND goals=${JSON.stringify(assessment.goals)}::jsonb AS same FROM personalization.assessment_submissions
          WHERE user_id=${userId} AND source_operation_id=${operationId}::uuid`);
        if (previous.rows[0]) {
          if (!previous.rows[0].same) throw new ConflictException({code:'operation_conflict',message:'Este pedido de evaluación ya se usó con otras respuestas.'});
          return;
        }
      }
      await tx
        .insert(assessments)
        .values({ userId, ...values })
        .onConflictDoUpdate({ target: assessments.userId, set: values });
    });
  }

  buy(userId: string, itemId: string): Promise<{ credits: number }> {
    if (!(itemId in SHOP)) throw new NotFoundException('Eso no está en la tienda.');
    const item = SHOP[itemId as ShopItemId];
    return asUser(this.db, userId, async (tx) => {
      const st = await lockStats(tx, userId);
      const [owned] = await tx.select({ itemId: purchases.itemId }).from(purchases).where(eq(purchases.itemId, itemId));
      if (owned) throw new ConflictException('Ya lo tienes en tu casa.');
      if (st.credits < item.price) throw new BadRequestException(`Te falta ${item.price - st.credits} de Energía Azul. ¡Sigue con tus desafíos!`);
      await tx.insert(purchases).values({ userId, itemId, price: item.price });
      const credits = st.credits - item.price;
      await tx.update(stats).set({ credits }).where(eq(stats.userId, userId));
      return { credits };
    });
  }
}

const missionKey = (m: Goal, week: string) => `mision:${m.id}:${week}`;
/** Consultas sin parámetros de avatar-missions con esta transacción (la persona ya está fijada). */
const query = (tx: Tx): MissionQuery => async (text, params) => {
  if (params?.length) throw new Error('mission_query_params');
  return (await tx.execute(sql.raw(text))).rows as Record<string, unknown>[];
};

async function routeOf(tx: Tx): Promise<IslandId[] | null> {
  const [row] = await tx.select({ route: assessments.route }).from(assessments);
  return row ? row.route : null;
}

async function challengesFor(tx: Tx, userId: string, date: string, route: IslandId[], hasMedicines: boolean) {
  const practicedRecently = !route.includes('conocimiento') && await practicedLettersRecently(tx, userId, date);
  const lessons = practicedRecently || route.includes('conocimiento') ? await completedLessons(tx, userId, date) : [];
  return dailyChallenges(userId, date, route, hasMedicines, { practicedRecently, lessons });
}

/** Fila de resumen de la persona, bloqueada hasta el final de la transacción (evita sumar o gastar dos veces). */
async function lockStats(tx: Tx, userId: string) {
  await tx.insert(stats).values({ userId }).onConflictDoNothing();
  const [row] = await tx.select().from(stats).where(eq(stats.userId, userId)).for('update');
  return row!;
}

async function countedLogSince(tx: Tx, day: string): Promise<{ activityId: string; date: string }[]> {
  return tx
    .select({ activityId: activityLog.activityId, date: activityLog.day })
    .from(activityLog)
    .where(and(eq(activityLog.counted, true), gte(activityLog.day, day)));
}

/** Avance de los grandes logros en una sola consulta (un agregado filtrado por logro). */
async function achievementTotals(tx: Tx, goals: readonly Goal[] = ACHIEVEMENTS): Promise<Record<string, number>> {
  const columns = Object.fromEntries(
    goals.map((g) => [
      g.id,
      sql<number>`(count(${g.count === 'dias' ? sql`distinct ${activityLog.day}` : sql`*`}) filter (where ${inArray(activityLog.activityId, [...g.activities])}))::int`,
    ]),
  );
  const [row] = await tx.select(columns).from(activityLog).where(eq(activityLog.counted, true));
  return (row ?? {}) as Record<string, number>;
}
