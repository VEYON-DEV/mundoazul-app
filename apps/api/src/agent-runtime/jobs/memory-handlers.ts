import type pg from 'pg';
import type { AgentAttemptStore } from '../postgres/attempts.js';
import type { AgentModelFactory } from '../providers/model-factory.js';
import type { AgentJobStore } from '../postgres/jobs.js';
import { insertAgentJob } from '../postgres/jobs.js';
import { loadMemorySources } from '../postgres/memory-sources.js';
import { checkpointInputs, CHECKPOINT_INSTRUCTIONS, validateCheckpointOutput } from '../memory/checkpoint-validation.js';
import { CURATOR_INSTRUCTIONS, validateCuratorOutput } from '../memory/curator-validation.js';
import { projectUserText } from '../engine/time-context.js';
import type { AgentJobHandler } from './ports.js';
import { AgentJobFailure } from './failure.js';
import { runJobModel } from './model-work.js';

interface Dependencies { pool: pg.Pool; models: Pick<AgentModelFactory, 'create'>; attempts: AgentAttemptStore; jobs: AgentJobStore }
export function checkpointHandler(deps: Dependencies): AgentJobHandler {
  return async (claim, signal) => {
    const batch = await loadMemorySources(deps.pool, claim);
    if (batch.through <= batch.from) throw new AgentJobFailure('stale_scope', false);
    const inputs = checkpointInputs(batch.sources, { nowUtc: new Date().toISOString(), timeZone: batch.timeZone });
    const safe = inputs.some(source => source.user !== null || source.assistant !== null || source.tools?.length);
    const summary = safe ? await runJobModel(deps, claim, 'checkpoint', CHECKPOINT_INSTRUCTIONS,
      JSON.stringify({ previous: batch.summary, sources: inputs }), signal, validateCheckpointOutput) : batch.summary;
    return { result: batch.omitted.length ? `Se omitieron por tamaño ${batch.omitted.length} entradas del resumen; el texto literal se conserva. Sin llamada al modelo para ellas.`
      : safe ? 'Resumen actualizado.' : 'Prefijo omitido por privacidad, sin llamada al modelo.', commit: async client => {
      const updated = await client.query(`UPDATE agent_runtime.checkpoints SET revision=revision+1,through_cursor=$5,summary=$6,
        pressure_target=CASE WHEN $5>=pressure_target THEN NULL ELSE pressure_target END,
        pressure_evidence=CASE WHEN $5>=pressure_target THEN NULL ELSE pressure_evidence END,blocked_reason=NULL,updated_at=clock_timestamp()
        WHERE user_id=$1 AND context_epoch=$2 AND revision=$3 AND through_cursor=$4 RETURNING revision`,
      [claim.userId, claim.contextEpoch, batch.revision, batch.from, batch.through, summary]);
      if (!updated.rowCount) throw new AgentJobFailure('stale_scope', false);
      if (batch.through < batch.target) await insertAgentJob(client, { identity: claim.identity, conversationId: claim.conversationId,
        epoch: claim.contextEpoch, turnId: claim.originTurnId, key: `checkpoint:${claim.contextEpoch}:${batch.through}:${batch.target}`,
        kind: 'checkpoint.compact', label: claim.label, payload: { target: batch.target }, runtime: claim.runtime, ttlSeconds: 86400 });
    } };
  };
}
export function curatorHandler(deps: Dependencies): AgentJobHandler {
  return async (claim, signal) => {
    const batch = await loadMemorySources(deps.pool, claim);
    const input = batch.curatorSources.map((source, index) => ({ source: `s${index + 1}`, sourceType: source.sourceType,
      text: projectUserText(source.text, source.occurredAt, batch.timeZone) }));
    if (Buffer.byteLength(JSON.stringify(JSON.stringify(input))) > 12_000) throw new AgentJobFailure('oversize_source', false);
    const facts = input.length ? await runJobModel(deps, claim, 'curator', CURATOR_INSTRUCTIONS, JSON.stringify(input), signal,
      raw => validateCuratorOutput(raw, batch.curatorSources)) : [];
    return { result: batch.omitted.length ? `Se omitieron por tamaño ${batch.omitted.length} entradas de la curación; el texto literal se conserva.`
      : 'Revisión de recuerdos terminada.', commit: async client => {
      const stable = await client.query(`SELECT 1 FROM agent_runtime.conversation_roots WHERE user_id=$1 AND context_epoch=$2
        AND last_activity_at=$3 AND last_activity_at<=clock_timestamp()-interval '600 seconds' FOR UPDATE`,
      [claim.userId, claim.contextEpoch, batch.lastActivity]);
      if (!stable.rowCount) throw new AgentJobFailure('stale_scope', false);
      const updated = await client.query(`UPDATE agent_runtime.curator_state SET through_cursor=$5,revision=revision+1,updated_at=clock_timestamp()
        WHERE user_id=$1 AND context_epoch=$2 AND revision=$3 AND through_cursor=$4 RETURNING user_id`,
      [claim.userId, claim.contextEpoch, batch.revision, batch.from, batch.through]);
      if (!updated.rowCount) throw new AgentJobFailure('stale_scope', false);
      for (const fact of facts) {
        const source = batch.curatorSources.find(item => item.turnId === fact.sourceTurnId)!;
        await client.query(`INSERT INTO agent_runtime.memories(user_id,context_epoch,source_turn_id,quote,occurred_at,tier,kind)
          VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`, [claim.userId, claim.contextEpoch, fact.sourceTurnId,
          fact.text, source.occurredAt, fact.kind === 'cold' ? 'archive' : 'recent', fact.kind]);
      }
      if (batch.through > batch.from) {
        const pending = await client.query(`SELECT 1 FROM agent_runtime.canonical_context_entries WHERE user_id=$1 AND context_epoch=$2
          AND source_cursor>$3 LIMIT 1`, [claim.userId, claim.contextEpoch, batch.through]);
        if (pending.rowCount) await insertAgentJob(client, { identity: claim.identity, conversationId: claim.conversationId,
          epoch: claim.contextEpoch, turnId: claim.originTurnId, key: `curator:${claim.contextEpoch}:${batch.through}`,
          kind: 'memory.curate', label: claim.label, payload: {}, runtime: claim.runtime, ttlSeconds: 86400 });
      }
    } };
  };
}
