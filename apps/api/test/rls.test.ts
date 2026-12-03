import { eq, inArray } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { asUser } from '../src/db/as-user.js';
import { createDb } from '../src/db/client.js';
import { reminders, user } from '../src/db/schema.js';

/*
 * Row Level Security de verdad contra el Postgres de desarrollo
 * (pnpm dev:db). Si no hay base de datos, se salta.
 */
const url = process.env.DATABASE_URL ?? 'postgres://mundoazul:mundoazul@localhost:5442/mundoazul';
const { db, pool } = createDb(url, 2);
const reachable = await pool.query('select 1').then(
  () => true,
  () => false,
);

const A = 'rls-prueba-a';
const B = 'rls-prueba-b';

describe.runIf(reachable)('Row Level Security', () => {
  afterAll(async () => {
    await db.delete(user).where(inArray(user.id, [A, B]));
    await pool.end();
  });

  it('cada persona ve y cambia solo lo suyo', async () => {
    await db.delete(user).where(inArray(user.id, [A, B]));
    await db.insert(user).values([
      { id: A, name: 'A', email: 'a@rls.invalid' },
      { id: B, name: 'B', email: 'b@rls.invalid' },
    ]);
    await asUser(db, A, (tx) => tx.insert(reminders).values({ userId: A, kind: 'fecha', title: 'De A', date: '2026-01-01' }));
    await asUser(db, B, (tx) => tx.insert(reminders).values({ userId: B, kind: 'fecha', title: 'De B', date: '2026-01-01' }));

    const seenByA = await asUser(db, A, (tx) => tx.select({ title: reminders.title }).from(reminders));
    expect(seenByA.map((r) => r.title)).toEqual(['De A']);

    // No puede escribir a nombre de otra persona…
    await expect(asUser(db, A, (tx) => tx.insert(reminders).values({ userId: B, kind: 'fecha', title: 'Intruso', date: '2026-01-01' }))).rejects.toThrow();
    // …ni borrar lo de otra persona aunque sepa su id.
    const [ofB] = await db.select({ id: reminders.id }).from(reminders).where(eq(reminders.userId, B));
    const deleted = await asUser(db, A, (tx) => tx.delete(reminders).where(eq(reminders.id, ofB!.id)).returning());
    expect(deleted).toHaveLength(0);
  });

  it('sin persona no se ve nada y los correos no se pueden leer', async () => {
    const none = await db.transaction(async (tx) => {
      await tx.execute("select set_config('role', 'mundoazul_app', true)");
      return tx.select({ id: reminders.id }).from(reminders);
    });
    expect(none).toHaveLength(0);
    await expect(asUser(db, A, (tx) => tx.select({ email: user.email }).from(user))).rejects.toThrow();
  });
});
