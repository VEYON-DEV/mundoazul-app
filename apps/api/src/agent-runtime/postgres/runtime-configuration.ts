import type pg from 'pg';
import type { AgentConfiguration, AgentCredentialMetadata, AgentRuntimeSnapshot, AgentOpsProbeRequest } from '@mundoazul/shared';
import type { AgentIdentity } from '../conversation/ports.js';
import { RuntimeConfigurationFailure, runtimeDigest, validateRuntime,parseBoundedRuntime } from '../runtime/validation.js';
import { inAgentTransaction } from './transaction.js';
import { inOpsTransaction } from './ops-transaction.js';

interface SnapshotRow { configuration: AgentConfiguration; digest: string; updated_at: Date; revision: string }
const snapshot = (row: SnapshotRow | undefined): AgentRuntimeSnapshot => {
  if (!row) throw new RuntimeConfigurationFailure('not_found');
  return { configuration: row.configuration, digest: row.digest, updated_at: row.updated_at.toISOString(), revision: Number(row.revision) };
};
async function appendVersion(client: pg.PoolClient, value: AgentRuntimeSnapshot, operator: string | null, reason: string) {
  await client.query(`INSERT INTO agent_runtime.runtime_versions(revision,digest,configuration,operator_id,reason)
    VALUES($1,$2,$3,$4,$5)`, [value.revision, value.digest, JSON.stringify(value.configuration), operator, reason]);
  for (const model of value.configuration.models) {
    await client.query(`INSERT INTO agent_runtime.rate_cards(runtime_digest,model_id,provider_id,remote_id,pricing)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [value.digest, model.id, model.provider_id, model.remote_id,
      model.pricing === null ? null : JSON.stringify(model.pricing)]);
  }
}

export class AgentRuntimeStore {
  constructor(private readonly pool: pg.Pool, readonly credentials: readonly AgentCredentialMetadata[],
    private readonly installedTools: readonly string[]) {}

  /** Trusted composition root only. Persisted operator choices always win after restart. */
  async seed(defaults: AgentConfiguration): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = (await client.query<SnapshotRow>(`INSERT INTO agent_runtime.runtime_configuration(configuration,digest)
        VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING *`, [JSON.stringify(defaults), runtimeDigest(defaults)])).rows[0];
      if (inserted) await appendVersion(client, snapshot(inserted), null, 'Configuración inicial');
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }

  /** Release CLI only, using the database owner. No account or additional Ops grant is created. */
  async promoteEditorial(editorial:AgentConfiguration['editorial'],expectedDigest:string,reason:string,apply=false) {
    if(!/^[a-f0-9]{64}$/.test(expectedDigest)||!reason.trim()||reason.trim().length>280)throw new RuntimeConfigurationFailure('invalid_configuration');
    const client=await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL lock_timeout='1s'");
      const owner=(await client.query(`SELECT current_user=pg_get_userbyid(c.relowner) OR r.rolsuper AS allowed
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_roles r ON r.rolname=current_user
        WHERE n.nspname='agent_runtime' AND c.relname='runtime_configuration'`)).rows[0];
      if(!owner?.allowed)throw new RuntimeConfigurationFailure('forbidden');
      const previous=snapshot((await client.query<SnapshotRow>('SELECT * FROM agent_runtime.runtime_configuration WHERE singleton FOR UPDATE')).rows[0]);
      if(previous.digest!==expectedDigest)throw new RuntimeConfigurationFailure('conflict');
      const configuration=parseBoundedRuntime({...previous.configuration,editorial});
      const digest=runtimeDigest(configuration),changed=digest!==previous.digest;
      let next=previous;
      if(apply&&changed) {
        next=snapshot((await client.query<SnapshotRow>(`UPDATE agent_runtime.runtime_configuration
          SET configuration=$1,digest=$2,revision=revision+1,updated_at=clock_timestamp() WHERE singleton AND digest=$3 RETURNING *`,
          [JSON.stringify(configuration),digest,expectedDigest])).rows[0]);
        await appendVersion(client,next,null,reason.trim());
        await client.query(`INSERT INTO agent_runtime.ops_audit_events(operator_id,action,target,details)
          VALUES(NULL,'runtime.editorial.promoted',$1,$2)`,[digest,JSON.stringify({previous_digest:previous.digest,revision:next.revision,reason:reason.trim(),source:'release-cli'})]);
      }
      await client.query('COMMIT');
      return {applied:apply&&changed,changed,previous_digest:previous.digest,digest,revision:next.revision};
    } catch(error) {await client.query('ROLLBACK');throw error;}
    finally {client.release();}
  }

  readForTurn(identity: AgentIdentity): Promise<AgentRuntimeSnapshot> {
    return inAgentTransaction(this.pool, identity, async client => snapshot(
      (await client.query<SnapshotRow>('SELECT * FROM agent_runtime.runtime_configuration WHERE singleton')).rows[0]));
  }
  readPinned(identity: AgentIdentity, turnId: string): Promise<AgentRuntimeSnapshot> {
    return inAgentTransaction(this.pool, identity, async client => snapshot((await client.query<SnapshotRow>(
      `SELECT v.configuration,v.digest,v.revision,v.created_at AS updated_at FROM agent_runtime.turns t
       JOIN agent_runtime.conversation_roots r ON r.user_id=t.user_id AND r.context_epoch=t.context_epoch
       JOIN agent_runtime.runtime_versions v ON v.digest=t.runtime_digest
       JOIN agent_runtime.audio_leases l ON l.user_id=t.user_id AND l.turn_id=t.id AND l.session_id=t.session_id
       WHERE t.user_id=$1 AND t.id=$2 AND t.session_id=$3 AND t.generation=r.generation
       AND t.playback_status='pending' AND t.status IN ('active','completed') AND l.expires_at>clock_timestamp()
       AND l.context_epoch=r.context_epoch AND l.generation=r.generation AND agent_runtime.person_session_valid() ORDER BY v.revision DESC LIMIT 1`,
      [identity.userId, turnId, identity.sessionId])).rows[0]));
  }
  readOps(identity: AgentIdentity) {
    return inOpsTransaction(this.pool, identity, false, async client => ({ ...snapshot(
      (await client.query<SnapshotRow>('SELECT * FROM agent_runtime.runtime_configuration WHERE singleton')).rows[0]),
    credentials: this.credentials.map(binding => ({ ...binding })) }));
  }

  update(identity: AgentIdentity, input: unknown, expectedDigest: string, reason: string): Promise<AgentRuntimeSnapshot> {
    const config = validateRuntime(input, this.credentials, this.installedTools);
    if (!/^[a-f0-9]{64}$/.test(expectedDigest) || !reason.trim() || reason.trim().length > 280) {
      return Promise.reject(new RuntimeConfigurationFailure('invalid_configuration'));
    }
    const digest = runtimeDigest(config);
    return inOpsTransaction(this.pool, identity, true, async client => {
      const previous = (await client.query<SnapshotRow>('SELECT * FROM agent_runtime.runtime_configuration WHERE singleton FOR UPDATE')).rows[0];
      if (!previous || previous.digest !== expectedDigest) throw new RuntimeConfigurationFailure('conflict');
      const next = snapshot((await client.query<SnapshotRow>(`UPDATE agent_runtime.runtime_configuration
        SET configuration=$1,digest=$2,revision=revision+1,updated_at=clock_timestamp() WHERE singleton RETURNING *`,
      [JSON.stringify(config), digest])).rows[0]);
      await appendVersion(client, next, identity.userId, reason.trim());
      await client.query(`INSERT INTO agent_runtime.ops_audit_events(operator_id,action,target,details)
        VALUES($1,'runtime.updated',$2,$3)`, [identity.userId, digest, JSON.stringify({ previous_digest: previous.digest, revision: next.revision, reason: reason.trim() })]);
      return next;
    });
  }

  history(identity: AgentIdentity) {
    return inOpsTransaction(this.pool, identity, false, async client => (await client.query(`SELECT v.revision::int,v.digest,v.reason,v.created_at,u.name AS operator
      FROM agent_runtime.runtime_versions v LEFT JOIN public."user" u ON u.id=v.operator_id ORDER BY v.revision DESC LIMIT 50`)).rows);
  }
  byDigest(identity: AgentIdentity, digest: string) {
    return inOpsTransaction(this.pool, identity, false, async client => ({ ...snapshot(
      (await client.query<SnapshotRow>(`SELECT configuration,digest,revision,created_at AS updated_at
        FROM agent_runtime.runtime_versions WHERE digest=$1 ORDER BY revision DESC LIMIT 1`, [digest])).rows[0]), credentials: this.credentials }));
  }
  prepareProbe(identity: AgentIdentity, request: AgentOpsProbeRequest): Promise<AgentRuntimeSnapshot> {
    return inOpsTransaction(this.pool, identity, true, async client => {
      const current = snapshot((await client.query<SnapshotRow>('SELECT * FROM agent_runtime.runtime_configuration WHERE singleton FOR UPDATE')).rows[0]);
      if (current.digest !== request.expected_digest) throw new RuntimeConfigurationFailure('conflict');
      const model = current.configuration.models.find(item => item.id === request.model_id);
      if (!model) throw new RuntimeConfigurationFailure('invalid_configuration');
      const role = request.role ?? 'conversation';
      const configuration = validateRuntime({ ...current.configuration, [role]: { ...current.configuration[role],
        model_id: model.id, reasoning: request.reasoning, max_output_tokens: Math.min(512, model.capabilities.max_output_tokens),
        max_context_tokens: Math.min(current.configuration[role].max_context_tokens, model.capabilities.context_tokens), temperature: null } },
      this.credentials, this.installedTools);
      const digest = runtimeDigest(configuration);
      await client.query(`INSERT INTO agent_runtime.rate_cards(runtime_digest,model_id,provider_id,remote_id,pricing)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [digest, model.id, model.provider_id, model.remote_id,
        model.pricing === null ? null : JSON.stringify(model.pricing)]);
      await client.query(`INSERT INTO agent_runtime.ops_audit_events(operator_id,action,target,details) VALUES($1,'model.probe.requested',$2,$3)`,
        [identity.userId, digest, JSON.stringify({ base_digest: current.digest, role, model_id: model.id, reasoning: request.reasoning, text_length: request.text.length })]);
      return { ...current, configuration, digest };
    });
  }
  async restore(identity: AgentIdentity, revision: number, expectedDigest: string, reason: string) {
    const configuration = await inOpsTransaction(this.pool, identity, true, async client =>
      (await client.query<{ configuration: AgentConfiguration }>('SELECT configuration FROM agent_runtime.runtime_versions WHERE revision=$1', [revision])).rows[0]?.configuration);
    if (!configuration) throw new RuntimeConfigurationFailure('not_found');
    return this.update(identity, configuration, expectedDigest, reason);
  }
}
