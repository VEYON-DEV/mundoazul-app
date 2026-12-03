import type { AvatarConfig } from '@mundoazul/shared';

/** Only the profile facts needed to decide where entry continues. */
export interface EntryProfile {
  avatar: AvatarConfig | null;
  profile: { nickname: string | null };
  consents: { datos: { accepted: boolean; outdated: boolean } | null };
}

/** Assessment history is optional; after setup the app opens on the world selector (Mis mundos). */
export function entryDestination(me: EntryProfile): '/avatar' | '/nombre' | '/permisos' | '/hoy' {
  if (!me.avatar) return '/avatar';
  if (!me.profile.nickname) return '/nombre';
  const data = me.consents.datos;
  if (!data || !data.accepted || data.outdated) return '/permisos';
  return '/hoy';
}
