import type { AgentRuntimeResponse } from './agent-runtime.js';

export interface AgentOpsContact { id: string; name: string; conversation_id: string; context_epoch: number;
  turns: number; last_activity_at: string }
export interface AgentOpsContactPage { contacts: AgentOpsContact[]; before: string | null }
export interface AgentOpsTurn { id: string; client_turn_id: string; context_epoch: number; generation: number; source_cursor: number;
  status: 'active' | 'completed' | 'superseded' | 'cancelled' | 'failed'; surface: 'app' | 'companion' | 'internal';
  interrupted_turn_id: string | null; playback_status: 'pending' | 'completed' | 'interrupted' | 'not_played' | 'legacy_unconfirmed'; heard_ms: number | null;
  interrupted: boolean | null; completed_text: string | null; runtime_digest: string | null; created_at: string; finished_at: string | null;
  generated_at: string | null; audio_sent_at: string | null; audio_duration_ms: number | null;
  metrics: Partial<Record<'stt_ms' | 'llm_first_token_ms' | 'llm_complete_ms' | 'tts_first_audio_ms' | 'total_ms', number>> }
export interface AgentOpsMessage { id: string; turn_id: string; role: 'user' | 'assistant'; content: string; is_partial: boolean; created_at: string }
export interface AgentOpsActivity { id: string; turn_id: string; step: number; ordinal: number; name: string;
  call: { id: string; name: string; input: Record<string, unknown> }; result: unknown;
  status: 'admitted' | 'completed' | 'failed' | 'unknown'; created_at: string; finished_at: string | null; detail_available?: boolean }
export interface AgentOpsTrace { id: string; kind: string; step: number | null; elapsed_ms: number; created_at: string;
  payload_state: 'recorded' | 'expired' | 'unavailable'; payload: unknown; expires_at: string | null }
export interface AgentOpsAttempt { id: string; turn_id: string | null; operation: string; status: string; provider_id: string; remote_id: string;
  runtime_digest: string; usage: Record<string, unknown>; amount: string | null; currency: string; duration_ms: number | null;
  first_output_ms: number | null; failure_code: string | null; created_at: string; finished_at: string | null }
export interface AgentOpsCheckpoint { revision: number; summary: string | null; through_cursor: number; context_epoch: number;
  pressure_target: number | null; pressure_evidence: Record<string, unknown> | null; blocked_reason: string | null;
  updated_at: string; literal_entries: number; pending_curator: number }
export interface AgentOpsMemory { id: string; quote: string; source_turn_id: string; occurred_at: string; saved_at: string;
  tier: 'recent' | 'archive' }
export interface AgentOpsMemoryResponse { checkpoint: AgentOpsCheckpoint; memories: AgentOpsMemory[] }
export interface AgentOpsContextEvent { id: string; provenance: 'app_activity' | 'server_event'; source_key: string;
  content: string; source_cursor: number; created_at: string }
export interface AgentOpsContactDetail { contact: AgentOpsContact; turns: AgentOpsTurn[]; messages: AgentOpsMessage[];
  activities: AgentOpsActivity[]; context_events: AgentOpsContextEvent[]; before: number | null }
export interface AgentOpsTurnDetail { turn: AgentOpsTurn; messages: AgentOpsMessage[]; trace: AgentOpsTrace[];
  activities: AgentOpsActivity[]; inputs: { id: string; step: number; runtime_digest: string; created_at: string;
    tools: { activity_id: string; model_result: unknown }[]; events: { event_id: string; model_role: string; content: string }[] }[];
  attempts: AgentOpsAttempt[] }
export interface AgentOpsCosts { attempts: number; unknown_attempts: number; known_amount: string;
  total_amount: string | null; currency: 'USD'; operations: { operation: string; attempts: number; unknown_attempts: number;
    known_amount: string; total_amount: string | null }[]; coverage: { complete: boolean; reason: string | null } }
export interface AgentOpsJob { id: string; alias: string; kind: 'checkpoint.compact' | 'memory.curate' | 'assistant.prepare'; label: string;
  status: 'accepted' | 'running' | 'completed' | 'failed' | 'cancelled' | 'unknown' | 'expired'; context_epoch: number;
  origin_turn_id: string | null; attempt_count: number; max_attempts: number; created_at: string; run_after: string;
  started_at: string | null; finished_at: string | null; failure_code: string | null; result: string | null; runtime_digest: string;
  queue_ms: number | null; run_ms: number | null }
export interface AgentOpsDelivery { id: string; event_id: string; channel: 'app_card' | 'avatar_speech';
  status: 'pending' | 'reserved' | 'started' | 'completed' | 'interrupted' | 'expired';
  heard_ms: number | null; created_at: string; started_at: string | null; completed_at: string | null; reentry_turn_id: string | null }
export interface AgentOpsBackground { jobs: AgentOpsJob[]; events: { id: string; job_id: string; kind: string; fact: string;
  created_at: string }[]; deliveries: AgentOpsDelivery[] }
export interface AgentOpsMe { user_id: string; role: 'viewer' | 'admin'; runtime: { revision: number; digest: string }; dropped_trace_events: number }
export type AgentOpsConfiguration = AgentRuntimeResponse;
export interface AgentOpsRuntimeVersion { revision: number; digest: string; operator: string | null; reason: string; created_at: string }
export interface AgentOpsRestore { revision: number; expected_digest: string; reason: string }
export interface AgentOpsError { code: 'unauthorized' | 'forbidden' | 'not_found' | 'invalid_configuration' | 'conflict'
  | 'provider_unavailable' | 'busy' | 'unavailable'; message: string; current?: { revision: number; digest: string } }
export interface AgentOpsTool { name: string; label: string; description: string; input_summary: string;
  background: boolean; default_enabled: boolean; requires: string[]; deadline_ms: number; interruption: 'cancels' | 'completes' }
export interface AgentOpsVoice { id: string; label: string; provider_id: string; language: string; sample: 'paid' | 'unavailable' }
export interface AgentOpsProbeRequest { expected_digest: string; model_id: string;
  role?: 'conversation' | 'curator' | 'checkpoint' | 'avatar';
  reasoning: 'auto' | 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'; text: string }
export interface AgentOpsProbeResponse { ok: boolean; attempt_id: string | null; text: string;
  duration_ms: number; first_output_ms: number | null; usage: Record<string, unknown>;
  amount: string | null; currency: 'USD'; error_code: string | null }
