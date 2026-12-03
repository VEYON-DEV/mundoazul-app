import type pg from 'pg';
import type { AgentRuntimeSnapshot } from '@mundoazul/shared';
import type { AgentIdentity } from '../conversation/ports.js';

export type AgentJobKind = 'checkpoint.compact' | 'memory.curate' | 'assistant.prepare';
export interface AgentJobClaim {
  id: string; userId: string; conversationId: string; contextEpoch: number; originTurnId: string | null;
  identity: AgentIdentity; alias: string; label: string; kind: AgentJobKind; payload: Record<string, unknown>;
  runtime: AgentRuntimeSnapshot; owner: string; attempt: number; maxAttempts: number;
}
export interface JobHandlerResult {
  readonly result: string;
  /** SQL-only domain commit, inside the same fenced transaction as job settlement. */
  commit?(client: pg.PoolClient): Promise<void>;
}
export type AgentJobHandler = (claim: AgentJobClaim, signal: AbortSignal) => Promise<JobHandlerResult>;
export interface AgentJobQueue {
  sweep(): Promise<void>;
  claim(owner: string): Promise<AgentJobClaim | null>;
  check(claim: AgentJobClaim): Promise<boolean>;
  complete(claim: AgentJobClaim, result: JobHandlerResult): Promise<boolean>;
  fail(claim: AgentJobClaim, code: string, retryable: boolean): Promise<void>;
  nextDue(): Promise<number | null>;
}
