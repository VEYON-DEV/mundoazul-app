import { createHash, randomUUID } from 'node:crypto';
import type pg from 'pg';
import { personalFactWriteSchema, personalFactDeleteSchema, type PersonalFactWrite, type PersonalFactDelete,
  type PersonalFactsResult, type PersonalFactKind } from '@mundoazul/shared';
import type { AgentIdentity,AgentTurn } from '../agent-runtime/conversation/ports.js';
import { lockedRoot } from '../agent-runtime/postgres/conversation-root.js';
import { inPersonTransaction } from '../db/person-transaction.js';
import { PersonalizationFailure } from './failure.js';
import { readPersonalFacts } from './fact-reader.js';
import { markPersonalContext,personalTurnText } from './context-privacy.js';

const aliasPrefix: Record<PersonalFactKind, string> = { allergy: 'alergia', condition_reported: 'salud', medication_reported: 'medicina',
  mobility: 'movilidad', available_minutes: 'tiempo', preferred_activities: 'actividades', communication_preference: 'conversacion' };
interface FactHead { fact_id: string; alias: string; kind: PersonalFactKind; revision: number; deleted: boolean }
type Change = { kind: 'write'; input: PersonalFactWrite } | { kind: 'delete'; input: PersonalFactDelete };

/** UI-confirmed writes. Model/curator/photo callers cannot use this as an inference sink. */
export class PersonalFactStore {
  constructor(private readonly pool: pg.Pool) {}

  read(identity: AgentIdentity) {
    return this.transaction(identity, async client => {
      return readPersonalFacts(client, identity.userId);
    });
  }
  async write(identity: AgentIdentity, raw: unknown,turn?:AgentTurn): Promise<PersonalFactsResult> {
    const parsed = personalFactWriteSchema.safeParse(raw);
    if (!parsed.success) throw new PersonalizationFailure('invalid_input');
    return this.change(identity, { kind: 'write', input: parsed.data },turn);
  }
  async remove(identity: AgentIdentity, raw: unknown): Promise<PersonalFactsResult> {
    const parsed = personalFactDeleteSchema.safeParse(raw);
    if (!parsed.success) throw new PersonalizationFailure('invalid_input');
    return this.change(identity, { kind: 'delete', input: parsed.data });
  }
  private transaction<T>(identity: AgentIdentity, action: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    return inPersonTransaction(this.pool,identity,()=>new PersonalizationFailure('session_expired'),action);
  }
  private change(identity: AgentIdentity, change: Change,turn?:AgentTurn): Promise<PersonalFactsResult> {
    const { operationId, expectedRevision } = change.input;
    const digest = createHash('sha256').update(JSON.stringify(change)).digest('hex');
    return this.transaction(identity, async client => {
      await lockedRoot(client, identity.userId);
      if(turn)await personalTurnText(client,identity,turn);
      await client.query('INSERT INTO personalization.person_state(user_id) VALUES($1) ON CONFLICT DO NOTHING', [identity.userId]);
      const state = (await client.query<{ revision: number; alias_sequence: number }>(
        'SELECT revision,alias_sequence FROM personalization.person_state WHERE user_id=$1 FOR UPDATE', [identity.userId])).rows[0]!;
      const previous = (await client.query('SELECT request_digest FROM personalization.personal_operations WHERE user_id=$1 AND operation_id=$2',
        [identity.userId, operationId])).rows[0];
      if (previous) {
        if (previous.request_digest !== null && previous.request_digest !== digest) throw new PersonalizationFailure('operation_conflict');
        // Return current state: a replay after a deletion must never return the old value.
        return { applied: false, snapshot: await readPersonalFacts(client, identity.userId) };
      }
      if (state.revision !== expectedRevision) throw new PersonalizationFailure('conflict');
      const recent = (await client.query(`SELECT count(*)::int AS count FROM personalization.personal_operations
        WHERE user_id=$1 AND created_at>clock_timestamp()-interval '1 minute'`, [identity.userId])).rows[0]!;
      if (recent.count >= 30) throw new PersonalizationFailure('rate_limit');
      const factId = change.input.factId ?? randomUUID();
      const head = (await client.query<FactHead>(`SELECT fact_id,alias,kind,revision,deleted FROM personalization.personal_facts
        WHERE user_id=$1 AND fact_id=$2 AND superseded_at IS NULL FOR UPDATE`, [identity.userId, factId])).rows[0];
      if (change.input.factId && (!head || head.deleted)) throw new PersonalizationFailure('not_found');
      if (change.kind === 'delete') await this.deleteFact(client, identity.userId, head!);
      else await this.writeFact(client, identity, change.input, factId, head, state.alias_sequence + 1);
      const root=await lockedRoot(client,identity.userId);
      if(turn)await markPersonalContext(client,identity.userId);
      const revision = state.revision + 1;
      await client.query(`UPDATE personalization.person_state SET revision=$2,alias_sequence=alias_sequence+$3,updated_at=clock_timestamp()
        WHERE user_id=$1`, [identity.userId, revision, head ? 0 : 1]);
      // Un cambio hecho en la app se avisa al personaje; uno de sus herramientas ya está en su resultado.
      const event = turn ? null : (await client.query(`INSERT INTO agent_runtime.context_events(user_id,conversation_id,context_epoch,source_key,provenance,content)
        VALUES($1,$2,$3,$4,'app_activity',$5) RETURNING id`, [identity.userId, root.id, root.contextEpoch, `personal:${operationId}`,
      `La persona confirmó ${change.kind === 'delete' ? 'el borrado de un dato' : 'un cambio'} de su ficha, revisión ${revision}. Consulta su estado vigente antes de usarla; este aviso no contiene valores ni pide una respuesta.`])).rows[0]!;
      await client.query(`INSERT INTO personalization.personal_operations(user_id,operation_id,request_digest,fact_id,resulting_revision,event_id)
        VALUES($1,$2,$3,$4,$5,$6)`, [identity.userId, operationId, change.kind === 'delete' ? null : digest, factId, revision, event?.id ?? null]);
      return { applied: true, snapshot: await readPersonalFacts(client, identity.userId) };
    });
  }

  private async writeFact(client: pg.PoolClient, identity: AgentIdentity, input: PersonalFactWrite,
    factId: string, head: FactHead | undefined, sequence: number) {
    if (head && head.kind !== input.fact.kind) throw new PersonalizationFailure('invalid_input');
    if (input.source.kind === 'conversation') {
      const source = await client.query(`SELECT 1 FROM agent_runtime.turns t JOIN agent_runtime.messages m ON m.turn_id=t.id AND m.user_id=t.user_id
        WHERE t.user_id=$1 AND t.id=$2 AND m.role='user' AND t.surface IN ('app','companion')`, [identity.userId, input.source.turnId]);
      if (!source.rowCount) throw new PersonalizationFailure('invalid_input');
    }
    if (!head) {
      const facts = (await client.query<{ kind: PersonalFactKind }>('SELECT kind FROM personalization.personal_facts WHERE user_id=$1 AND superseded_at IS NULL AND NOT deleted', [identity.userId])).rows;
      if (facts.length >= 64 || sequence > 999_999_999) throw new PersonalizationFailure('fact_limit');
      if (!['allergy','condition_reported','medication_reported'].includes(input.fact.kind) && facts.some(fact => fact.kind === input.fact.kind)) {
        throw new PersonalizationFailure('already_declared');
      }
    }
    if (head) {
      await this.retireHistory(client, identity.userId, factId);
    }
    await client.query(`INSERT INTO personalization.personal_facts(user_id,fact_id,revision,alias,kind,value,source_kind,source_turn_id,consent_mode)
      VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)`, [identity.userId, factId, (head?.revision ?? 0) + 1,
      head?.alias ?? `${aliasPrefix[input.fact.kind]}-${sequence}`, input.fact.kind, JSON.stringify(input.fact.value), input.source.kind,
      input.source.kind === 'conversation' ? input.source.turnId : null, input.source.kind === 'manual' ? 'explicit_request' : input.authorization]);
  }

  private async retireHistory(client: pg.PoolClient, userId: string, factId: string) {
    // Corrections and deletions share the same erasure boundary for values and their hashes.
    await client.query(`UPDATE personalization.personal_facts SET value=NULL,deleted=true,source_turn_id=NULL,
      superseded_at=coalesce(superseded_at,clock_timestamp()) WHERE user_id=$1 AND fact_id=$2`, [userId, factId]);
    // Retain only a retired operation ID: every reuse is inert, with no recoverable value-derived hash.
    await client.query('UPDATE personalization.personal_operations SET request_digest=NULL WHERE user_id=$1 AND fact_id=$2', [userId, factId]);
  }

  private async deleteFact(client: pg.PoolClient, userId: string, head: FactHead) {
    await this.retireHistory(client, userId, head.fact_id);
    await client.query(`INSERT INTO personalization.personal_facts(user_id,fact_id,revision,alias,kind,value,source_kind,consent_mode,deleted)
      VALUES($1,$2,$3,$4,$5,NULL,'manual','explicit_request',true)`, [userId, head.fact_id, head.revision + 1, head.alias, head.kind]);
  }
}
