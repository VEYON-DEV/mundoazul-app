import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Reminder, ReminderInput } from '@mundoazul/shared';
import { eq, sql } from 'drizzle-orm';
import { cancelReminderNotices, ensureReminderNotices } from '../avisos/reminder-notices.js';
import { asUser, type Tx } from '../db/as-user.js';
import type { Db } from '../db/client.js';
import { reminders } from '../db/schema.js';
import { DB } from '../tokens.js';
import type { MissionQuery } from './avatar-missions.js';

type Row = typeof reminders.$inferSelect;

/** Agenda de la Torre del Tiempo: medicinas, citas y fechas especiales. Cada una programa sola sus avisos al celular. */
@Injectable()
export class AgendaService {
  constructor(@Inject(DB) private readonly db: Db) {}

  list(userId: string): Promise<Reminder[]> {
    return asUser(this.db, userId, async (tx) => {
      const all = await listReminders(tx);
      // Los anotados antes de que hubiera avisos también los reciben; los ya programados no se repiten.
      await ensureReminderNotices(paramQuery(tx), userId, all);
      return all;
    });
  }

  add(userId: string, input: ReminderInput): Promise<Reminder> {
    return asUser(this.db, userId, async (tx) => {
      const [row] = await tx
        .insert(reminders)
        .values({
          userId,
          kind: input.kind,
          title: input.title,
          times: input.kind === 'medicina' ? input.times : null,
          date: input.kind === 'medicina' ? null : input.date,
          time: input.kind === 'cita' ? (input.time ?? null) : null,
          notes: input.notes ?? null,
        })
        .returning();
      const reminder = toReminder(row!);
      await ensureReminderNotices(paramQuery(tx), userId, [reminder]);
      return reminder;
    });
  }

  remove(userId: string, id: string): Promise<void> {
    return asUser(this.db, userId, async (tx) => {
      const gone = await tx.delete(reminders).where(eq(reminders.id, id)).returning({ id: reminders.id });
      if (gone.length === 0) throw new NotFoundException('No encontré ese recordatorio.');
      await cancelReminderNotices(paramQuery(tx), id);
    });
  }
}

/** Recordatorios de la persona (Row Level Security filtra por ella). */
export async function listReminders(tx: Tx): Promise<Reminder[]> {
  const rows = await tx.select().from(reminders).orderBy(reminders.createdAt);
  return rows.map(toReminder);
}

function toReminder(r: Row): Reminder {
  const notes = r.notes ? { notes: r.notes } : {};
  if (r.kind === 'medicina') return { id: r.id, kind: 'medicina', title: r.title, times: r.times ?? [], ...notes };
  if (r.kind === 'cita') return { id: r.id, kind: 'cita', title: r.title, date: r.date ?? '', ...(r.time ? { time: r.time } : {}), ...notes };
  return { id: r.id, kind: 'fecha', title: r.title, date: r.date ?? '', ...notes };
}

/** Consultas con $1, $2… de los avisos, como parámetros de Drizzle en esta transacción (la persona ya está fijada). */
const paramQuery = (tx: Tx): MissionQuery => async (text, params = []) => {
  const chunks = text.split(/\$(\d+)/).map((part, i) => i % 2 ? sql`${params[Number(part) - 1]}` : sql.raw(part));
  return (await tx.execute(sql.join(chunks))).rows as Record<string, unknown>[];
};
