import type pg from 'pg';
import type { AgentRole, AgentRuntimeSnapshot } from '@mundoazul/shared';
import type { AgentIdentity, AgentTurn } from '../conversation/ports.js';
import { AgentStoreFailure } from '../conversation/ports.js';
import type { LanguageUsage } from '../engine/model.js';
import { priceUsage } from '../runtime/pricing.js';
import { inAgentTransaction } from './transaction.js';

export class AgentAttemptStore {
  constructor(private readonly pool: pg.Pool) {}
  admit(identity: AgentIdentity, turn: Pick<AgentTurn, 'id'> | null, snapshot: AgentRuntimeSnapshot, role: AgentRole, jobId?: string,sourceKey?:string): Promise<string> {
    if(sourceKey&&(!sourceKey.length||sourceKey.length>240))throw new AgentStoreFailure('invalid_input');
    return inAgentTransaction(this.pool, identity, async client => {
      const modelId = snapshot.configuration[role].model_id;
      const row = (await client.query<{ id: string }>(`INSERT INTO agent_runtime.provider_attempts
        (user_id,turn_id,operation,rate_card_id,runtime_digest,job_id,source_key)
        SELECT $1,$2,$3,id,$4,$6,$7 FROM agent_runtime.rate_cards WHERE runtime_digest=$4 AND model_id=$5
        ON CONFLICT DO NOTHING RETURNING id`,
      [identity.userId, turn?.id ?? null, role, snapshot.digest, modelId, jobId ?? null,sourceKey??null])).rows[0];
      if (!row) throw new AgentStoreFailure('conflict');
      return row.id;
    });
  }
  settle(identity: AgentIdentity, attemptId: string, outcome: { status: 'completed' | 'failed' | 'unknown'; usage: LanguageUsage;
    durationMs: number; firstOutputMs?: number; code?: string }): Promise<void> {
    return inAgentTransaction(this.pool, identity, async client => {
      const row = (await client.query<{ pricing: Parameters<typeof priceUsage>[0] }>(`SELECT r.pricing
        FROM agent_runtime.provider_attempts a JOIN agent_runtime.rate_cards r ON r.id=a.rate_card_id
        WHERE a.user_id=$1 AND a.id=$2 AND a.status='admitted' FOR UPDATE OF a`, [identity.userId, attemptId])).rows[0];
      if (!row) throw new AgentStoreFailure('conflict');
      const safeUsage = Object.fromEntries(Object.entries(outcome.usage).filter(([key, value]) =>
        key === 'requestId' ? typeof value === 'string' && /^[A-Za-z0-9_.:/@+-]{1,128}$/.test(value)
          : ['inputTokens', 'outputTokens', 'totalInputTokens', 'totalOutputTokens', 'cachedInputTokens', 'cacheWriteTokens', 'reasoningTokens',
            'audioSeconds', 'characters', 'utf8Bytes', 'requests'].includes(key) && typeof value === 'number' && Number.isFinite(value) && value >= 0));
      const amount = priceUsage(row.pricing, safeUsage);
      await client.query(`UPDATE agent_runtime.provider_attempts SET status=$3,usage=$4,amount=$5,duration_ms=$6,
        first_output_ms=$7,failure_code=$8,finished_at=clock_timestamp() WHERE user_id=$1 AND id=$2`,
      [identity.userId, attemptId, outcome.status, JSON.stringify(safeUsage), amount, Math.max(0, Math.round(outcome.durationMs)),
        outcome.firstOutputMs === undefined ? null : Math.max(0, Math.round(outcome.firstOutputMs)), outcome.code ?? null]);
    });
  }
}
