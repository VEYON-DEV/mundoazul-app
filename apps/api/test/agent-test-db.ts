import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from '../src/db/client.js';

export function agentTestDatabase() {
  const raw = process.env.AGENT_TEST_DATABASE_URL;
  if (!raw) return null;
  const url = new URL(raw);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.pathname !== '/mundoazul_agent_test') {
    throw new Error('Agent tests require the isolated local mundoazul_agent_test database');
  }
  const database = createDb(raw, 3);
  return { ...database, migrate: () => migrate(database.db,
    { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) }) };
}
