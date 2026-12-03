/** Ported lifecycle semantics: Peluchia conversation-store, voice-store and voice-session. */
export interface AgentIdentity { readonly userId: string; readonly sessionId: string }
export type TurnStatus = 'active' | 'completed' | 'superseded' | 'cancelled' | 'failed';
export interface ConversationRoot { readonly id: string; readonly contextEpoch: number; readonly generation: number; readonly timeZone: string }
export interface PlaybackReceipt {
  /** Null means the player confirmed completion but exposes no media position. */
  readonly heardMs: number | null;
  readonly interrupted: boolean;
  readonly completedText?: string;
  readonly notPlayed?: true;
}
export interface BeginAgentTurn {
  readonly clientTurnId: string;
  readonly text: string;
  readonly surface: 'app' | 'companion';
  readonly interruptedTurnId?: string;
  readonly playback?: PlaybackReceipt;
  readonly screen?: string;
  readonly ephemeralScreen?:boolean;
  /** La app inició el turno (no hay habla): se guarda como contexto de la app, nunca como palabras de la persona. */
  readonly trigger?: 'companion_start';
  readonly companionGoal?: string;
}
export interface AgentTurn {
  readonly id: string;
  readonly conversationId: string;
  readonly userId: string;
  readonly sessionId: string;
  readonly contextEpoch: number;
  readonly generation: number;
  readonly sourceCursor: number;
  readonly status: TurnStatus;
  readonly created: boolean;
  readonly occurredAt: string;
  readonly interruptedTurnId: string | null;
  readonly ephemeralScreen?:boolean;
}
export interface ContextMessage {
  readonly role: 'user' | 'assistant';
  readonly content: string;
  readonly occurredAt: string;
  readonly sourceTurnId?: string;
  readonly sourceEventId?: string;
  readonly sourceCursor: number;
  readonly provenance: 'user_speech' | 'assistant' | 'app_activity' | 'server_event';
  readonly image?: import('../engine/model.js').LanguageImage;
  /**
   * Lo dijo en un turno con su pantalla que terminó y escuchó: se le respondió, pero esa respuesta no se guarda
   * (puede citar la pantalla). Sin la marca, el modelo veía su pedido sin respuesta y lo volvía a atender.
   * Es el id de ese turno.
   */
  readonly answeredOnScreen?: string;
}
export class AgentStoreFailure extends Error {
  constructor(readonly code: 'not_found' | 'conflict' | 'lease_busy' | 'lease_lost' | 'invalid_input' | 'daily_limit') { super(code); }
}
