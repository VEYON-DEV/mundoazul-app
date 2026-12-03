import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { schema } from './schema.js';

export type Db = NodePgDatabase<typeof schema>;

/**
 * Pool acotado: pocas conexiones reutilizadas, espera corta por una conexión
 * libre y límites en el servidor para que ninguna consulta ni transacción
 * olvidada retenga una conexión.
 */
export function createDb(databaseUrl: string, max = 10): { db: Db; pool: pg.Pool } {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: 'mundoazul-api',
    options: '-c statement_timeout=5000 -c idle_in_transaction_session_timeout=10000',
  });
  return { db: drizzle(pool, { schema }), pool };
}
