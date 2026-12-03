import { Inject, Injectable } from '@nestjs/common';
import {
  type AvatarConfig,
  CONSENT_KINDS,
  CONSENTS,
  type ConsentDecision,
  type ConsentKind,
  normalizeAvatar,
  type ProfileResponse,
  type ProfileUpdate,
} from '@mundoazul/shared';
import { desc, eq } from 'drizzle-orm';
import { asUser, type Tx } from '../db/as-user.js';
import type { Db } from '../db/client.js';
import { assessments, avatars, consents, profiles, user } from '../db/schema.js';
import { DB } from '../tokens.js';
import { saveAvatarRecord,type AvatarWriteOptions } from './avatar-record.js';

export interface ConsentState {
  version: string;
  accepted: boolean;
  /** true si aceptó una versión anterior y hay que volver a preguntarle. */
  outdated: boolean;
}

export interface MeResponse {
  profile: ProfileResponse;
  avatar: AvatarConfig | null;
  avatarRevision:number;
  avatarConfigVersion:4;
  consents: Record<ConsentKind, ConsentState | null>;
  /** Ya hizo la evaluación inicial. */
  assessed: boolean;
}

/** Datos de la persona. Todo pasa por asUser: Row Level Security en Postgres. */
@Injectable()
export class MeService {
  constructor(@Inject(DB) private readonly db: Db) {}

  get(userId: string): Promise<MeResponse> {
    return asUser(this.db, userId, async (tx) => {
      const [row] = await tx
        .select({ name: user.name, phoneNumber: user.phoneNumber, isAnonymous: user.isAnonymous, nickname: profiles.nickname })
        .from(user)
        .leftJoin(profiles, eq(profiles.userId, user.id))
        .where(eq(user.id, userId));
      const [avatarRow] = await tx.select({ config: avatars.config,revision:avatars.revision }).from(avatars).where(eq(avatars.userId, userId));
      const [assessed] = await tx.select({ userId: assessments.userId }).from(assessments).where(eq(assessments.userId, userId));
      const consentState = await latestConsents(tx);

      const avatar = avatarRow ? normalizeAvatar(avatarRow.config) : null;
      const requiredOk = CONSENT_KINDS.every((kind) => {
        if (!CONSENTS[kind].required) return true;
        const state = consentState[kind];
        return state !== null && state.accepted && !state.outdated;
      });

      return {
        profile: {
          name: row?.name ?? '',
          nickname: row?.nickname ?? null,
          phoneNumber: row?.phoneNumber ?? null,
          anonymous: Boolean(row?.isAnonymous),
          onboarded: Boolean(row?.nickname) && requiredOk && avatar !== null,
        },
        avatar,
        avatarRevision:avatarRow?.revision??0,
        avatarConfigVersion:4,
        consents: consentState,
        assessed: Boolean(assessed),
      };
    });
  }

  updateProfile(userId: string, input: ProfileUpdate): Promise<void> {
    return asUser(this.db, userId, async (tx) => {
      await tx.update(user).set({ name: input.name }).where(eq(user.id, userId));
      await tx
        .insert(profiles)
        .values({ userId, nickname: input.nickname })
        .onConflictDoUpdate({ target: profiles.userId, set: { nickname: input.nickname } });
    });
  }

  saveAvatar(userId:string,config:unknown,source:'manual'|'fotos',options:AvatarWriteOptions){
    return saveAvatarRecord(this.db,userId,config,source,options);
  }

  /** ¿Aceptó la versión vigente de este consentimiento? */
  hasConsent(userId: string, kind: ConsentKind): Promise<boolean> {
    return asUser(this.db, userId, async (tx) => {
      const state = (await latestConsents(tx))[kind];
      return state !== null && state.accepted && !state.outdated;
    });
  }

  recordConsent(userId: string, decision: ConsentDecision): Promise<void> {
    return asUser(this.db, userId, async (tx) => {
      await tx.insert(consents).values({ userId, ...decision });
    });
  }
}

/** Última decisión de cada consentimiento, en una sola consulta (RLS deja solo las de la persona). */
async function latestConsents(tx: Tx): Promise<Record<ConsentKind, ConsentState | null>> {
  const rows = await tx
    .selectDistinctOn([consents.kind], { kind: consents.kind, version: consents.version, accepted: consents.accepted })
    .from(consents)
    .orderBy(consents.kind, desc(consents.createdAt));
  const out = Object.fromEntries(CONSENT_KINDS.map((k) => [k, null])) as Record<ConsentKind, ConsentState | null>;
  for (const r of rows) {
    const kind = r.kind as ConsentKind;
    if (kind in CONSENTS) out[kind] = { version: r.version, accepted: r.accepted, outdated: r.version !== CONSENTS[kind].version };
  }
  return out;
}
