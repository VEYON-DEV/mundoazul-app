import { TEMP_NAME } from '@mundoazul/shared';
import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { avatars, consents, profiles, user } from '../db/schema.js';

/**
 * Cuando una cuenta anónima guarda su número, pasa sus datos a la cuenta del número.
 * Si esa cuenta ya existía (la persona cambió de celular), se respeta lo que ya tenía
 * y solo se completa lo que le falte. Better Auth borra la cuenta anónima después.
 */
export async function moveAnonymousData(db: Db, fromUserId: string, toUserId: string): Promise<void> {
  if (fromUserId === toUserId) return;
  await db.transaction(async (tx) => {
    // Disabling inference cannot discard stored history or ficha data during linking.
    await tx.execute(sql`SELECT agent_runtime.link_persons(${fromUserId},${toUserId})`);
    const [from] = await tx.select({ name: user.name }).from(user).where(eq(user.id, fromUserId));
    const [to] = await tx.select({ name: user.name }).from(user).where(eq(user.id, toUserId));
    if (from && to && to.name === TEMP_NAME && from.name !== TEMP_NAME) {
      await tx.update(user).set({ name: from.name }).where(eq(user.id, toUserId));
    }

    const [profile] = await tx.select().from(profiles).where(eq(profiles.userId, fromUserId));
    if (profile) {
      await tx.insert(profiles).values({ userId: toUserId, nickname: profile.nickname }).onConflictDoNothing();
    }

    const [avatar] = await tx.select().from(avatars).where(eq(avatars.userId, fromUserId));
    if (avatar) {
      await tx
        .insert(avatars)
        .values({ userId: toUserId, config: avatar.config, source: avatar.source })
        .onConflictDoNothing();
    }

    // El historial de consentimientos se conserva completo.
    await tx.update(consents).set({ userId: toUserId }).where(eq(consents.userId, fromUserId));
  });
}
