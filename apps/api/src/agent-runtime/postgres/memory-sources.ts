import type pg from 'pg';
import type { AgentJobClaim } from '../jobs/ports.js';
import { AgentJobFailure } from '../jobs/failure.js';
import type { CheckpointSource, CuratorSource } from '../memory/ports.js';
import type { StepToolCall } from '../engine/model.js';
import type { CanonicalSourceRow } from './context.js';
import { inWorkerTransaction } from './worker-transaction.js';
import { projectUserText } from '../engine/time-context.js';

export interface MemorySourceBatch {
  readonly revision: number; readonly from: number; readonly through: number; readonly target: number;
  readonly summary: string | null; readonly lastActivity: string; readonly timeZone: string;
  readonly sources: readonly CheckpointSource[]; readonly curatorSources: readonly CuratorSource[];
  readonly omitted: readonly number[];
}
export function loadMemorySources(pool: pg.Pool, claim: AgentJobClaim): Promise<MemorySourceBatch> {
  return inWorkerTransaction(pool, async client => {
    const root = (await client.query(`SELECT *,last_activity_at::text AS last_activity_token FROM agent_runtime.conversation_roots WHERE user_id=$1 AND context_epoch=$2`,
      [claim.userId, claim.contextEpoch])).rows[0];
    if (!root) throw new AgentJobFailure('stale_scope', false);
    const compact = claim.kind === 'checkpoint.compact';
    const state = (await client.query(`SELECT * FROM agent_runtime.${compact ? 'checkpoints' : 'curator_state'}
      WHERE user_id=$1 AND context_epoch=$2`, [claim.userId, claim.contextEpoch])).rows[0];
    if (!state) throw new AgentJobFailure('stale_scope', false);
    const from = Number(state.through_cursor), revision = Number(state.revision);
    const target = compact ? Number(state.pressure_target) : Number.MAX_SAFE_INTEGER;
    if (compact && (!state.pressure_target || target !== Number(claim.payload.target))) throw new AgentJobFailure('stale_scope', false);
    const candidates = (await client.query<CanonicalSourceRow>(`SELECT * FROM agent_runtime.canonical_context_entries
      WHERE user_id=$1 AND context_epoch=$2 AND source_cursor>$3 AND source_cursor<=$4 ORDER BY source_cursor LIMIT 24`,
    [claim.userId, claim.contextEpoch, from, target])).rows;
    const rows: CanonicalSourceRow[] = [], omitted: number[] = []; let bytes = 0;
    for (const row of candidates) {
      if (!row.complete) { if (!rows.length) throw new AgentJobFailure('incomplete_source', true); break; }
      const projection = [...rows, row].filter(item => item.user_text !== null && item.origin !== 'server_event').map((item, index) => ({
        source: `s${index + 1}`, sourceType: item.origin === 'voice' ? 'child_speech' : 'app_context',
        text: projectUserText(item.user_text!, item.created_at.toISOString(), root.time_zone as string),
      }));
      if (compact && bytes + Number(row.byte_size) > 10000 || Buffer.byteLength(JSON.stringify(JSON.stringify(projection))) > 12000) {
        if (rows.length) break;
        // Preserve the literal source, advance derived coverage with an explicit omission, and make no paid call for it.
        omitted.push(Number(row.source_cursor));
        rows.push({ ...row, user_text: null, assistant_text: null, byte_size: '256', literal_messages: 0 });
        break;
      }
      rows.push(row); bytes += Number(row.byte_size);
    }
    const ids = rows.filter(row => compact && row.origin === 'voice' && !omitted.includes(Number(row.source_cursor))).map(row => row.source_id);
    const pairs = (await client.query<{ turn_id: string; call: StepToolCall; result: unknown }>(`SELECT c.turn_id,c.call,r.result
      FROM agent_runtime.tool_calls c JOIN agent_runtime.tool_results r ON r.activity_id=c.id AND r.user_id=c.user_id
      WHERE c.user_id=$1 AND c.turn_id=ANY($2::uuid[]) ORDER BY c.created_at,c.step,c.ordinal`, [claim.userId, ids])).rows;
    const sources = rows.map((row): CheckpointSource => ({ cursor: Number(row.source_cursor), turnId: row.source_id,
      occurredAt: row.created_at.toISOString(), sourceType: row.origin === 'voice' ? 'child_speech' : row.origin === 'app_activity' ? 'app_context' : 'server_event',
      user: row.user_text, userPartial: row.user_partial ?? false, assistant: row.assistant_text, assistantPartial: row.assistant_partial ?? false,
      status: row.status, playback: row.playback_status, complete: row.complete,
      exchanges: pairs.filter(pair => pair.turn_id === row.source_id).map(pair => ({ call: pair.call, result: pair.result })) }));
    const curatorSources = rows.filter(row => row.user_text !== null && row.origin !== 'server_event').map((row): CuratorSource => ({
      sourceType: row.origin === 'voice' ? 'child_speech' : 'app_context', occurredAt: row.created_at.toISOString(),
      cursor: Number(row.source_cursor), turnId: row.source_id, conversationId: claim.conversationId, text: row.user_text!,
    }));
    return { revision, from, through: rows.length ? Number(rows.at(-1)!.source_cursor) : from, target,
      summary: compact ? state.summary as string | null : null, lastActivity: root.last_activity_token as string,
      timeZone: root.time_zone as string, sources, curatorSources, omitted };
  });
}
