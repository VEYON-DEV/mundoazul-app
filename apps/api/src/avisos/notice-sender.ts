import type pg from 'pg';
import { NOTICE_URL, type NoticeOpen } from './avatar-notices.js';
import type { PushSender } from './fcm.js';

/*
 * Manda los avisos vencidos a los celulares de cada persona. Corre con la conexión del servidor
 * (sin persona fijada) porque recorre todas las cuentas. Cada aviso se reclama antes de enviarlo
 * (sending_at, SKIP LOCKED): dos réplicas no lo mandan dos veces, y uno que quedó a medias por un
 * reinicio no se repite a ciegas. Un aviso que se atrasó más de LATE no se manda (una medicina a
 * destiempo confunde): queda como perdido o, si es diario, pasa al día siguiente.
 */

const LATE_MS = 30 * 60_000;
const STALE_CLAIM = '5 minutes';
const BATCH = 50;

export interface DueNotice { id: string; userId: string; text: string; open: NoticeOpen; nextAt: Date; daily: boolean }
export interface SweepResult { sent: number; missed: number; gone: number; retry: number }

/** El siguiente día a la misma hora, saltando los que ya pasaron. */
export function nextDaily(at: Date, now: Date): Date {
  let next = at.getTime() + 86_400_000;
  while (next <= now.getTime()) next += 86_400_000;
  return new Date(next);
}

export class NoticeSender {
  constructor(private readonly pool: pg.Pool, private readonly push: PushSender, private readonly title = 'MundoAzul') {}

  async sweep(now = new Date()): Promise<SweepResult> {
    const result: SweepResult = { sent: 0, missed: 0, gone: 0, retry: 0 };
    // Reclamos viejos: el envío pudo salir o no; no se repite, se cierra como si hubiera salido.
    const stale = await this.pool.query(`SELECT id, next_at, daily FROM avatar_notices
      WHERE state = 'pending' AND sending_at < now() - interval '${STALE_CLAIM}'`);
    for (const row of stale.rows) await this.finish(String(row.id), Boolean(row.daily), new Date(row.next_at), now, 'sent');

    const claimed = await this.pool.query(`WITH due AS (
        SELECT id FROM avatar_notices WHERE state = 'pending' AND sending_at IS NULL AND next_at <= $1
        ORDER BY next_at LIMIT ${BATCH} FOR UPDATE SKIP LOCKED)
      UPDATE avatar_notices n SET sending_at = now() FROM due WHERE n.id = due.id
      RETURNING n.id, n.user_id, n.text, n.open, n.next_at, n.daily`, [now.toISOString()]);
    for (const row of claimed.rows) {
      const notice: DueNotice = { id: String(row.id), userId: String(row.user_id), text: String(row.text), open: row.open as NoticeOpen, nextAt: new Date(row.next_at), daily: Boolean(row.daily) };
      if (now.getTime() - notice.nextAt.getTime() > LATE_MS) {
        result.missed++;
        await this.finish(notice.id, notice.daily, notice.nextAt, now, 'missed');
        continue;
      }
      const outcome = await this.deliver(notice, result);
      if (outcome === 'retry') {
        // Ningún celular lo aceptó todavía: se vuelve a intentar en la siguiente vuelta, hasta LATE.
        await this.pool.query('UPDATE avatar_notices SET sending_at = NULL WHERE id = $1', [notice.id]);
        continue;
      }
      await this.finish(notice.id, notice.daily, notice.nextAt, now, 'sent');
    }
    return result;
  }

  /** sent si al menos un celular lo aceptó o ninguno lo puede recibir; retry si todos fallaron por ahora. */
  private async deliver(notice: DueNotice, result: SweepResult): Promise<'sent' | 'retry'> {
    const devices = await this.pool.query('SELECT token FROM push_devices WHERE user_id = $1', [notice.userId]);
    let accepted = false, retry = false;
    for (const { token } of devices.rows as { token: string }[]) {
      const outcome = await this.push.send(token, { title: this.title, body: notice.text, url: NOTICE_URL[notice.open] }).catch(() => 'retry' as const);
      if (outcome === 'sent') { accepted = true; result.sent++; }
      else if (outcome === 'gone') { result.gone++; await this.pool.query('DELETE FROM push_devices WHERE token = $1 AND user_id = $2', [token, notice.userId]); }
      else { retry = true; result.retry++; }
    }
    return !accepted && retry ? 'retry' : 'sent';
  }

  private async finish(id: string, daily: boolean, nextAt: Date, now: Date, how: 'sent' | 'missed'): Promise<void> {
    if (daily) {
      await this.pool.query(`UPDATE avatar_notices SET next_at = $2, sending_at = NULL, last_sent_at = CASE WHEN $3 THEN now() ELSE last_sent_at END
        WHERE id = $1 AND state = 'pending'`, [id, nextDaily(nextAt, now).toISOString(), how === 'sent']);
      return;
    }
    await this.pool.query(`UPDATE avatar_notices SET state = $2, sending_at = NULL, last_sent_at = CASE WHEN $2 = 'sent' THEN now() ELSE last_sent_at END
      WHERE id = $1 AND state = 'pending'`, [id, how]);
  }
}
