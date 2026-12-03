import type { StepExchange } from '../engine/model.js';

export interface CheckpointSource {
  readonly occurredAt?: string | null;
  readonly sourceType?: 'child_speech' | 'app_context' | 'server_event';
  readonly exchanges?: readonly Pick<StepExchange, 'call' | 'result'>[];
  readonly complete?: boolean;
  readonly cursor: number; readonly turnId: string;
  readonly user: string | null; readonly userPartial: boolean;
  readonly assistant: string | null; readonly assistantPartial: boolean;
  readonly status: string; readonly playback: string;
}
export interface CheckpointInput { readonly source: string; readonly user: string | null; readonly userPartial: boolean;
  readonly assistant: string | null; readonly assistantPartial: boolean; readonly status: string; readonly playback: string;
  readonly tools?: readonly { readonly tool: string; readonly input: unknown; readonly result: unknown }[] }
export interface CuratorSource { readonly sourceType: 'child_speech' | 'app_context'; readonly occurredAt?: string | null;
  readonly cursor: number; readonly turnId: string; readonly conversationId: string; readonly text: string }
export interface CuratedFact { readonly kind: 'profile' | 'hot' | 'cold'; readonly text: string; readonly sourceCursor: number;
  readonly sourceTurnId: string; readonly sourceConversationId: string }
