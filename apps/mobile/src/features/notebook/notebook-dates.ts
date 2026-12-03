/*
 * Fechas del cuaderno, siempre en hora de Lima (UTC−5 todo el año): cuándo se
 * anotó algo («hoy, 10:12») y los días de un plan («Mañana», «sábado 1 de noviembre»).
 */

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const LIMA_OFFSET = -5 * 3_600_000;
const DAY = 86_400_000;

function limaDay(ms: number) {
  const d = new Date(ms + LIMA_OFFSET);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), day: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes() };
}

/** «hoy, 10:12», «ayer, 18:05», «28 de octubre» o «3 de mayo de 2025». */
export function whenText(iso: string, now = new Date()): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'sin fecha';
  const t = limaDay(ms);
  const n = limaDay(now.getTime());
  const days = Math.round((Date.UTC(n.y, n.m, n.day) - Date.UTC(t.y, t.m, t.day)) / DAY);
  const clock = `${t.hh}:${String(t.mm).padStart(2, '0')}`;
  if (days === 0) return `hoy, ${clock}`;
  if (days === 1) return `ayer, ${clock}`;
  return `${t.day} de ${MONTHS[t.m]}${t.y === n.y ? '' : ` de ${t.y}`}`;
}

/** El día de hoy en Lima, como «2026-10-30». */
export function limaToday(now = new Date()): string {
  return new Date(now.getTime() + LIMA_OFFSET).toISOString().slice(0, 10);
}

/** Un día del calendario más `n` días («2026-10-30» + 2 → «2026-11-01»). */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** «jueves 30 de octubre». */
export function longDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
}

/** «Hoy», «Mañana», «Ayer» o la fecha larga con mayúscula. */
export function dayText(date: string, today: string): string {
  if (date === today) return 'Hoy';
  if (date === addDays(today, 1)) return 'Mañana';
  if (date === addDays(today, -1)) return 'Ayer';
  const long = longDate(date);
  return long.charAt(0).toUpperCase() + long.slice(1);
}

/** El último día de algo que empieza en `start` y dura `days` días. */
export const lastDay = (start: string, days: number): string => addDays(start, Math.max(1, days) - 1);

/** «30 de octubre», sin el día de la semana. */
export const shortDate = (date: string): string => longDate(date).replace(/^\S+ /, '');

/** «del 30 de octubre al 5 de noviembre» o «solo el jueves 30 de octubre». */
export function rangeText(start: string, days: number): string {
  if (days <= 1) return `solo el ${longDate(start)}`;
  return `del ${shortDate(start)} al ${shortDate(lastDay(start, days))}`;
}
