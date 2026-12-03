import { activityById, addDays, limaDate, type ActivityId, type Goal, type IslandId } from '@mundoazul/shared';

/*
 * Misiones que crea tu personaje cuando la persona acepta su propuesta. Las de actividades
 * (crear_mision) cuentan solo actividades de la app hechas desde que se creó la misión y hasta su
 * plazo. Las de charla (crear_mision_charla) se cumplen conversando: las da por cumplidas tu
 * personaje (cumplir_mision). Las dos acreditan una vez la Energía Azul que eligió el personaje.
 * Las consultas corren con la persona fijada (Row Level Security), así que no filtran por usuario.
 */

export const MAX_MISSION_CREDITS = 1_000_000;
export const MAX_ACTIVE_MISSIONS = 20;

export interface MissionView {
  id: string; number: number; title: string; island: IslandId; activities: ActivityId[];
  /** actividad: se cumple sola con la app; charla: la da por cumplida tu personaje. */
  kind: 'actividad' | 'charla'; task: string | null;
  count: 'dias' | 'veces'; target: number; credits: number; dueAt: Date; state: 'active' | 'completed' | 'cancelled';
  progress: number;
}
export interface NewMission {
  title: string; activities: readonly ActivityId[]; count: 'dias' | 'veces'; target: number; days: number; credits: number;
}
export interface NewTalkMission { title: string; task: string; days: number; credits: number }
/** Una consulta sin parámetros; el que llama la corre con su transacción (Drizzle o pg). */
export type MissionQuery = (text: string, params?: readonly unknown[]) => Promise<Record<string, unknown>[]>;

const SELECT = `SELECT m.id, m.number, m.title, m.island, m.activities, m.kind, m.task, m.count, m.target, m.credits, m.due_at, m.state,
  CASE WHEN m.kind = 'charla' THEN (m.state = 'completed')::int ELSE LEAST(m.target, (SELECT CASE WHEN m.count = 'dias' THEN count(DISTINCT l.day) ELSE count(*) END FROM activity_log l
    WHERE l.user_id = m.user_id AND l.counted AND l.activity_id = ANY(m.activities)
      AND l.created_at >= m.created_at AND l.created_at <= m.due_at))::int END AS progress
  FROM avatar_missions m`;

function view(row: Record<string, unknown>): MissionView {
  return { id: String(row.id), number: Number(row.number), title: String(row.title), island: row.island as IslandId,
    activities: row.activities as ActivityId[], kind: row.kind as MissionView['kind'], task: row.task === null ? null : String(row.task), count: row.count as MissionView['count'], target: Number(row.target),
    credits: Number(row.credits), dueAt: new Date(row.due_at as string | Date), state: row.state as MissionView['state'],
    progress: Number(row.progress) };
}

export const missionAlias = (number: number) => `mision-${number}`;

/** Fin del último día del plazo en Lima (UTC−5 todo el año): 1 es solo hoy, 7 es una semana. */
export function missionDueAt(days: number, now = new Date()): Date {
  return new Date(`${addDays(limaDate(now), days - 1)}T23:59:59.999-05:00`);
}
export const dueLabel = (due: Date) => new Intl.DateTimeFormat('es-PE',
  { timeZone: 'America/Lima', weekday: 'long', day: 'numeric', month: 'long' }).format(due).replace(',', '');

/** «Haz Caminata en 3 días distintos hasta el viernes 20 de noviembre.» o, en una de charla, qué conversar. */
export function describeMission(m: Pick<MissionView, 'activities' | 'count' | 'target' | 'dueAt'> & { task?: string | null }): string {
  if (m.task) return `${m.task} Se cumple conversando con tu personaje, hasta el ${dueLabel(m.dueAt)}.`;
  const names = m.activities.map(id => activityById(id)?.title ?? id);
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} o ${names.at(-1)!}`;
  const how = m.count === 'dias' ? `en ${m.target} ${m.target === 1 ? 'día' : 'días distintos'}` : `${m.target} ${m.target === 1 ? 'vez' : 'veces'}`;
  return `Haz ${list} ${how} hasta el ${dueLabel(m.dueAt)}.`;
}

/** Las activas y vigentes, y las cumplidas en los últimos 14 días: lo que se ve en Mis logros. */
export async function visibleMissions(query: MissionQuery): Promise<MissionView[]> {
  return (await query(`${SELECT} WHERE (m.state = 'active' AND m.due_at > now())
    OR (m.state = 'completed' AND m.completed_at > now() - interval '14 days')
    ORDER BY m.state = 'completed', m.number DESC LIMIT 30`)).map(view);
}
export async function activeMissions(query: MissionQuery): Promise<MissionView[]> {
  return (await query(`${SELECT} WHERE m.state = 'active' AND m.due_at > now() ORDER BY m.number`)).map(view);
}

/** Forma de las misiones fijas, para la pestaña Misiones de Mis logros (la app ya las pinta). */
export function missionGoal(m: MissionView): Goal & { progress: number; done: boolean } {
  const done = m.state === 'completed' || m.progress >= m.target;
  return { id: `ia-${m.number}`, title: m.title,
    goal: done ? `¡Cumplida! Te dio ${m.credits} de Energía Azul.` : m.kind === 'charla' ? describeMission(m) : `${describeMission(m)} Te la propuso tu personaje.`,
    island: m.island, activities: m.activities, count: m.count, target: m.target, credits: m.credits, progress: m.progress, done };
}

/** Para el contexto del turno: alias, avance, plazo y premio; si no hay ninguna, lo dice (una ocasión para proponer). */
export function missionsSummary(missions: readonly MissionView[]): string {
  if (!missions.length) return 'Todavía no hay misiones con la persona.';
  return 'Misiones que creaste con la persona: ' + missions.map(m => m.state === 'completed'
    ? `${missionAlias(m.number)} «${m.title}», cumplida (dio ${m.credits} de Energía Azul)`
    : m.kind === 'charla'
      ? `${missionAlias(m.number)} «${m.title}», de charla: ${m.task} Hasta el ${dueLabel(m.dueAt)}, da ${m.credits} de Energía Azul; la das por cumplida tú con cumplir_mision`
      : `${missionAlias(m.number)} «${m.title}», ${m.progress} de ${m.target} ${m.count === 'dias' ? 'días' : 'veces'}, hasta el ${dueLabel(m.dueAt)}, da ${m.credits} de Energía Azul`).join('; ') + '.';
}

/** Error de argumentos que permite corregir la llamada, o null si la misión es posible. */
export function missionProblem(input: NewMission): string | null {
  if (input.count === 'dias' && input.target > input.days)
    return `No la creé: ${input.target} días distintos no caben en un plazo de ${input.days} ${input.days === 1 ? 'día' : 'días'}. Ajusta la meta o el plazo.`;
  if (!input.activities.every(id => activityById(id))) return 'No la creé: usa actividades de la lista ofrecida.';
  return null;
}

/** Crea la misión una sola vez por operación; repetir la llamada devuelve la misma. */
export async function createMission(query: MissionQuery, userId: string, operation: string, input: NewMission): Promise<string> {
  const problem = missionProblem(input);
  if (problem) return problem;
  const previous = await query('SELECT number, title FROM avatar_missions WHERE operation = $1', [operation]);
  if (previous[0]) return `Este pedido ya fue atendido: es ${missionAlias(Number(previous[0].number))} «${String(previous[0].title)}».`;
  const active = await activeMissions(query);
  if (active.length >= MAX_ACTIVE_MISSIONS) return `No la creé: ya hay ${MAX_ACTIVE_MISSIONS} misiones activas. Pregunta cuál cancelar.`;
  const activities = [...new Set(input.activities)];
  const island = activityById(activities[0]!)!.island;
  const dueAt = missionDueAt(input.days);
  const [row] = await query(`INSERT INTO avatar_missions(user_id, number, operation, title, island, activities, count, target, credits, due_at)
    SELECT $1, coalesce(max(number), 0) + 1, $2, $3, $4, $5, $6, $7, $8, $9 FROM avatar_missions RETURNING number`,
  [userId, operation, input.title, island, activities, input.count, input.target, input.credits, dueAt.toISOString()]);
  const alias = missionAlias(Number(row!.number));
  return `Creé la misión ${alias} «${input.title}»: ${describeMission({ ...input, activities, dueAt })} Al cumplirse se acreditan solas ${input.credits} de Energía Azul, una vez. Ya aparece en Mis logros, pestaña Misiones.`;
}

/** Una misión de charla: la persona la cumple conversando y tu personaje la da por cumplida. */
export async function createTalkMission(query: MissionQuery, userId: string, operation: string, input: NewTalkMission): Promise<string> {
  const previous = await query('SELECT number, title FROM avatar_missions WHERE operation = $1', [operation]);
  if (previous[0]) return `Este pedido ya fue atendido: es ${missionAlias(Number(previous[0].number))} «${String(previous[0].title)}».`;
  const active = await activeMissions(query);
  if (active.length >= MAX_ACTIVE_MISSIONS) return `No la creé: ya hay ${MAX_ACTIVE_MISSIONS} misiones activas. Pregunta cuál cancelar.`;
  const dueAt = missionDueAt(input.days);
  const [row] = await query(`INSERT INTO avatar_missions(user_id, number, operation, title, island, activities, kind, task, count, target, credits, due_at)
    SELECT $1, coalesce(max(number), 0) + 1, $2, $3, 'ciudad', '{}', 'charla', $4, 'veces', 1, $5, $6 FROM avatar_missions RETURNING number`,
  [userId, operation, input.title, input.task, input.credits, dueAt.toISOString()]);
  const alias = missionAlias(Number(row!.number));
  return `Creé la misión de charla ${alias} «${input.title}»: ${describeMission({ activities: [], count: 'veces', target: 1, dueAt, task: input.task })} Cuando la persona la cumpla conversando, dala por cumplida con cumplir_mision y se acreditan ${input.credits} de Energía Azul, una vez. Ya aparece en Mis logros, pestaña Misiones.`;
}

/** Tu personaje da por cumplida una misión de charla: la marca y acredita su Energía Azul una sola vez. */
export async function completeTalkMission(query: MissionQuery, userId: string, alias: string): Promise<string> {
  const number = Number(/^mision-([1-9][0-9]{0,8})$/.exec(alias)?.[1]);
  if (!number) return 'No la cumplí: usa el alias de la misión, por ejemplo mision-2.';
  const [row] = await query(`UPDATE avatar_missions SET state = 'completed', completed_at = now()
    WHERE number = $1 AND kind = 'charla' AND state = 'active' AND due_at > now() RETURNING id, title, credits`, [number]);
  if (row) {
    const credits = Number(row.credits);
    const [paid] = await query(`INSERT INTO rewards(user_id, key, credits) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING key`, [userId, `ia:${String(row.id)}`, credits]);
    if (paid) await query(`INSERT INTO stats(user_id, credits) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET credits = stats.credits + EXCLUDED.credits, updated_at = now()`, [userId, credits]);
    return `Cumplida ${alias} «${String(row.title)}»: se acreditaron ${credits} de Energía Azul. Ya se ve en Mis logros.`;
  }
  const [other] = await query('SELECT kind, state, due_at FROM avatar_missions WHERE number = $1', [number]);
  if (!other) return `No encontré ${alias}. Revisa las misiones en el contexto del turno.`;
  if (other.kind !== 'charla') return `No la cumplí: ${alias} se cumple sola cuando la persona hace sus actividades en la app.`;
  if (other.state !== 'active') return `No la cumplí: ${alias} ya está ${other.state === 'completed' ? 'cumplida' : 'cancelada'}.`;
  return `No la cumplí: ${alias} venció el ${dueLabel(new Date(other.due_at as string | Date))}. Puedes proponer otra.`;
}

export async function cancelMission(query: MissionQuery, alias: string): Promise<string> {
  const number = Number(/^mision-([1-9][0-9]{0,8})$/.exec(alias)?.[1]);
  if (!number) return 'No la cancelé: usa el alias de la misión, por ejemplo mision-2.';
  const [row] = await query(`UPDATE avatar_missions SET state = 'cancelled' WHERE number = $1 AND state = 'active' RETURNING title`, [number]);
  if (row) return `Cancelé la misión ${alias} «${String(row.title)}». Ya no da Energía Azul.`;
  const [other] = await query('SELECT state FROM avatar_missions WHERE number = $1', [number]);
  return other ? `No la cancelé: ${alias} ya está ${other.state === 'completed' ? 'cumplida' : 'cancelada'}.` : `No encontré ${alias}. Revisa las misiones en el contexto del turno.`;
}
