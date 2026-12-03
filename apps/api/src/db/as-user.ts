import { sql } from 'drizzle-orm';
import type { Db } from './client.js';

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Corre fn en una transacción como la persona: rol mundoazul_app y app.user_id.
 * Row Level Security (migración 0003) garantiza que solo vea y cambie sus
 * propias filas aunque una consulta olvide filtrar. Una sola ida al servidor
 * para configurar la transacción y tomar el mismo lock de persona que usa el
 * motor y la vinculación, antes de bloquear estadísticas o insertar actividades.
 * Dentro del lock solo se ejecuta SQL breve: nunca proveedores, streaming ni I/O externo.
 */
export function asUser<T>(db: Db, userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('role', 'mundoazul_app', true), set_config('app.user_id', ${userId}, true),
      pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||${userId},0))`);
    return fn(tx);
  });
}
