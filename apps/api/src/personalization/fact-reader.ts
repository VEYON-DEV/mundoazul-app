import type pg from 'pg';
import { personalFactValueSchema, type PersonalFact, type PersonalFactsSnapshot } from '@mundoazul/shared';

export async function readPersonalFacts(client: pg.PoolClient, userId: string): Promise<PersonalFactsSnapshot> {
  const state = (await client.query<{ revision: number; updated_at: Date }>(
    'SELECT revision,updated_at FROM personalization.person_state WHERE user_id=$1', [userId])).rows[0];
  const facts = (await client.query<{
    fact_id: string; alias: string; revision: number; kind: PersonalFact['kind']; value: PersonalFact['value'];
    source_kind: 'manual' | 'conversation'; source_turn_id: string | null; consent_mode: PersonalFact['authorization']; confirmed_at: Date;
  }>(`SELECT fact_id,alias,revision,kind,value,source_kind,source_turn_id,consent_mode,confirmed_at
    FROM personalization.personal_facts WHERE user_id=$1 AND superseded_at IS NULL AND NOT deleted
    ORDER BY confirmed_at,fact_id`, [userId])).rows;
  return { revision: state?.revision ?? 0, updatedAt: state?.updated_at.toISOString() ?? null,
    facts: facts.map(row => ({ ...personalFactValueSchema.parse({ kind: row.kind, value: row.value }), id: row.fact_id, alias: row.alias, revision: row.revision,
      confirmedAt: row.confirmed_at.toISOString(), authorization: row.consent_mode,
      source: row.source_kind === 'manual' ? { kind: 'manual' as const } : { kind: 'conversation' as const, turnId: row.source_turn_id },
    })) };
}
