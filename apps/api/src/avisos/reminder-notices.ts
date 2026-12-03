import { createHash } from 'node:crypto';
import { addDays, limaDate, type Reminder } from '@mundoazul/shared';
import type { MissionQuery } from '../juego/avatar-missions.js';
import { createNotice, type NewNotice } from './avatar-notices.js';

/*
 * Avisos que salen solos de la agenda (medicinas, citas y fechas): no hay que pedirlos. Pasan por
 * el servicio de avisos de Google, así que no llevan el nombre de la medicina ni de la cita.
 * Cada aviso tiene una operación fija derivada del recordatorio: repetir no lo duplica y, al borrar
 * el recordatorio, se cancelan los suyos que falten.
 */

/** Hasta 6 horas de una medicina; una cita usa 2. */
const MAX_PER_REMINDER = 6;

/** UUID estable (forma v5) para el aviso n del recordatorio. */
export function reminderOperation(reminderId: string, n: number): string {
  const h = createHash('sha256').update(`mundoazul-reminder:${reminderId}:${n}`).digest('hex');
  const variant = ((parseInt(h[16]!, 16) & 3) | 8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Una hora antes de HH:MM, o null si la cita es antes de la 1:00. */
const hourBefore = (time: string): string | null => {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return h >= 1 ? `${String(h - 1).padStart(2, '0')}:${String(m).padStart(2, '0')}` : null;
};

/** Qué avisos le tocan a un recordatorio. today es la fecha de Lima. */
export function reminderNoticePlan(r: Reminder, today: string): NewNotice[] {
  if (r.kind === 'medicina') {
    return r.times.slice(0, MAX_PER_REMINDER).map(time => ({ text: `Hora de tu medicina de las ${time} 💊`, date: today, time, daily: true, open: 'medicinas' }));
  }
  if (r.kind === 'cita') {
    const eve = addDays(r.date, -1);
    if (r.time) {
      const before = hourBefore(r.time);
      return [
        { text: `Mañana tienes una cita a las ${r.time} 📅`, date: eve, time: '19:00', daily: false, open: 'hoy' },
        ...(before ? [{ text: `Tu cita es en una hora, a las ${r.time} 📅`, date: r.date, time: before, daily: false, open: 'hoy' as const }] : []),
      ];
    }
    return [
      { text: 'Mañana tienes una cita 📅', date: eve, time: '19:00', daily: false, open: 'hoy' },
      { text: 'Hoy tienes una cita 📅', date: r.date, time: '08:00', daily: false, open: 'hoy' },
    ];
  }
  return [{ text: 'Hoy es una fecha especial que anotaste 🎉', date: r.date, time: '09:00', daily: false, open: 'hoy' }];
}

/**
 * Programa los avisos que falten de estos recordatorios. Los de una vez que ya pasaron no consultan
 * nada; los ya programados (o enviados, o cancelados por la persona) no se repiten.
 */
export async function ensureReminderNotices(query: MissionQuery, userId: string, reminders: readonly Reminder[], now = new Date()): Promise<void> {
  const today = limaDate(now);
  const wanted = reminders.flatMap(r => reminderNoticePlan(r, today).map((notice, n) => ({ notice, operation: reminderOperation(r.id, n) })));
  if (!wanted.length) return;
  const placeholders = wanted.map((_, i) => `$${i + 1}`).join(', ');
  const existing = new Set((await query(`SELECT operation::text AS operation FROM avatar_notices WHERE operation::text IN (${placeholders})`,
    wanted.map(w => w.operation))).map(row => String(row.operation)));
  for (const { notice, operation } of wanted) {
    if (!existing.has(operation)) await createNotice(query, userId, operation, notice, now);
  }
}

/** Al borrar un recordatorio, sus avisos pendientes ya no llegan. */
export async function cancelReminderNotices(query: MissionQuery, reminderId: string): Promise<void> {
  const operations = Array.from({ length: MAX_PER_REMINDER }, (_, n) => reminderOperation(reminderId, n));
  await query(`UPDATE avatar_notices SET state = 'cancelled' WHERE state = 'pending'
    AND operation::text IN (${operations.map((_, i) => `$${i + 1}`).join(', ')})`, operations);
}
