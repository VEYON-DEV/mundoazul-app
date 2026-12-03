import { TEMP_NAME } from '@mundoazul/shared';
import { getOAuthState } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { profiles, user } from '../db/schema.js';

/** «Rosa María Quispe» → «Rosa». Solo letras; nada si el nombre no sirve para llamar a alguien. */
export function firstName(name: string | null | undefined): string | null {
  if (!name || name.trim() === TEMP_NAME) return null;
  const first = name.trim().split(/\s+/)[0] ?? '';
  return /^\p{L}[\p{L}'.-]{0,39}$/u.test(first) ? first : null;
}

/** La cuenta anónima que se está pasando a Google, si la hay (dato del servidor, no del cliente). */
export async function anonymousLinkSource(): Promise<string | null> {
  try {
    const id = (await getOAuthState())?.serverContext?.anonymousUserId;
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

/**
 * Quien entra con Google ya trae su nombre: se usa el primero para llamarle. Nunca pisa un
 * apodo elegido, tampoco el que traía su cuenta anónima al pasarse a Google.
 */
export async function nicknameFromGoogle(db: Db, userId: string, anonymousUserId: string | null = null): Promise<void> {
  const [chosen] = anonymousUserId
    ? await db.select({ nickname: profiles.nickname }).from(profiles).where(eq(profiles.userId, anonymousUserId))
    : [];
  const [row] = await db.select({ name: user.name }).from(user).where(eq(user.id, userId));
  const nickname = chosen?.nickname ?? firstName(row?.name);
  if (nickname) await db.insert(profiles).values({ userId, nickname }).onConflictDoNothing();
}
