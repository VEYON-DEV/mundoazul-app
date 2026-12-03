import type { MissionQuery } from '../juego/avatar-missions.js';

/*
 * Avisos que programa tu personaje (programar_aviso): un texto corto que llega al celular a la
 * hora pedida, una vez o cada día, aunque la app esté cerrada. Las horas son de Lima (UTC−5 todo
 * el año). Las consultas corren con la persona fijada (Row Level Security), así que no filtran por
 * usuario; el envío lo hace notice-sender con su propia conexión.
 */

export const MAX_ACTIVE_NOTICES = 30;
export const NOTICE_OPEN = ['casa', 'hoy', 'objetivos', 'notas', 'misiones', 'mundos', 'medicinas'] as const;
export type NoticeOpen = (typeof NOTICE_OPEN)[number];

/** A dónde lleva el aviso al tocarlo: rutas de la app, nunca una construida por el modelo. */
export const NOTICE_URL: Record<NoticeOpen, string> = {
  casa: '/yo',
  hoy: '/yo?section=cuaderno&page=today',
  objetivos: '/yo?section=cuaderno&page=goals',
  notas: '/yo?section=cuaderno&page=notes',
  misiones: '/avance',
  mundos: '/mundo',
  medicinas: '/actividad/medicinas',
};

export interface NewNotice { text: string; date: string; time: string; daily: boolean; open: NoticeOpen }

export const noticeAlias = (number: number) => `aviso-${number}`;

/** La hora de Lima de ese día y hora, o null si la fecha u hora no existen (30 de febrero, 25:00). */
export function limaInstant(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const at = new Date(`${date}T${time}:00-05:00`);
  if (Number.isNaN(at.getTime())) return null;
  // Lima no cambia de hora: restar 5 h devuelve el mismo día si la fecha existía.
  return new Date(at.getTime() - 5 * 3_600_000).toISOString().slice(0, 10) === date ? at : null;
}

const whenLabel = (at: Date) => new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(at).replace(',', '');
const hourLabel = (at: Date) => new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);

/** Programa el aviso una sola vez por operación; repetir la llamada devuelve el mismo. */
export async function createNotice(query: MissionQuery, userId: string, operation: string, input: NewNotice, now = new Date()): Promise<string> {
  let at = limaInstant(input.date, input.time);
  if (!at) return 'No lo programé: usa una fecha AAAA-MM-DD y una hora HH:MM que existan, por ejemplo 2026-11-14 y 09:00.';
  // Cada día: si la primera hora ya pasó, empieza mañana a la misma hora.
  if (input.daily) while (at.getTime() <= now.getTime()) at = new Date(at.getTime() + 86_400_000);
  if (at.getTime() <= now.getTime() + 30_000) return `No lo programé: ${input.date} ${input.time} ya pasó en Lima. Elige una hora futura.`;
  const previous = await query('SELECT number FROM avatar_notices WHERE operation = $1', [operation]);
  if (previous[0]) return `Este pedido ya fue atendido: es ${noticeAlias(Number(previous[0].number))}.`;
  const [active] = await query(`SELECT count(*)::int AS n FROM avatar_notices WHERE state = 'pending'`);
  if (Number(active?.n) >= MAX_ACTIVE_NOTICES) return `No lo programé: ya hay ${MAX_ACTIVE_NOTICES} avisos. Pregunta cuál cancelar.`;
  const [row] = await query(`INSERT INTO avatar_notices(user_id, number, operation, text, open, next_at, daily)
    SELECT $1, coalesce(max(number), 0) + 1, $2, $3, $4, $5, $6 FROM avatar_notices RETURNING number`,
  [userId, operation, input.text, input.open, at.toISOString(), input.daily]);
  const [devices] = await query('SELECT count(*)::int AS n FROM push_devices');
  const when = input.daily ? `cada día a las ${hourLabel(at)}, desde el ${whenLabel(at)}` : `el ${whenLabel(at)}`;
  const reach = Number(devices?.n) > 0 ? 'Llegará a su celular aunque la app esté cerrada.'
    : 'Ojo: su celular todavía no tiene los avisos activados (necesita la app nueva y permitir notificaciones), así que por ahora no le llegará.';
  return `Programé ${noticeAlias(Number(row!.number))} ${when}: «${input.text}». ${reach}`;
}

export async function cancelNotice(query: MissionQuery, alias: string): Promise<string> {
  const number = Number(/^aviso-([1-9][0-9]{0,8})$/.exec(alias)?.[1]);
  if (!number) return 'No lo cancelé: usa el alias del aviso, por ejemplo aviso-2.';
  const [row] = await query(`UPDATE avatar_notices SET state = 'cancelled' WHERE number = $1 AND state = 'pending' RETURNING text`, [number]);
  if (row) return `Cancelé ${alias}: «${String(row.text)}». Ya no llegará.`;
  const [other] = await query('SELECT state FROM avatar_notices WHERE number = $1', [number]);
  return other ? `No lo cancelé: ${alias} ya ${other.state === 'cancelled' ? 'estaba cancelado' : 'se envió'}.` : `No encontré ${alias}. Revisa los avisos en el contexto del turno.`;
}

/** Para el contexto del turno: si su celular recibe avisos y los que están programados. */
export async function noticesSummary(query: MissionQuery): Promise<string> {
  const [devices] = await query('SELECT count(*)::int AS n FROM push_devices');
  const rows = await query(`SELECT number, text, next_at, daily FROM avatar_notices WHERE state = 'pending' ORDER BY next_at LIMIT ${MAX_ACTIVE_NOTICES}`);
  const reach = Number(devices?.n) > 0 ? 'Su celular recibe avisos con la app cerrada.' : 'Su celular todavía no tiene los avisos activados.';
  if (!rows.length) return `${reach} No hay avisos programados.`;
  return `${reach} Avisos programados: ` + rows.map(r => {
    const at = new Date(r.next_at as string | Date);
    return `${noticeAlias(Number(r.number))} «${String(r.text)}» ${r.daily ? `cada día a las ${hourLabel(at)}` : `el ${whenLabel(at)}`}`;
  }).join('; ') + '.';
}
