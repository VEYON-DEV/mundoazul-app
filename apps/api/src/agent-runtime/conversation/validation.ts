import { createHash } from 'node:crypto';
import { AgentStoreFailure, type BeginAgentTurn, type PlaybackReceipt } from './ports.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function requireAgentId(id: string): void {
  if (!uuid.test(id)) throw new AgentStoreFailure('invalid_input');
}
export function validatePlayback(receipt: PlaybackReceipt, privateTurn = false): void {
  if ((receipt.heardMs !== null && (!Number.isSafeInteger(receipt.heardMs) || receipt.heardMs < 0 || receipt.heardMs > 600_000))
    || typeof receipt.interrupted !== 'boolean' || (receipt.completedText?.length ?? 0) > 8000
    || (receipt.heardMs === 0 && receipt.completedText?.trim())
    || (receipt.notPlayed !== undefined && (receipt.notPlayed !== true || receipt.heardMs !== 0 || receipt.interrupted || receipt.completedText))
    || (!privateTurn && receipt.heardMs === null && !receipt.interrupted && !receipt.completedText?.trim())) throw new AgentStoreFailure('invalid_input');
}
export function validateBegin(input: BeginAgentTurn): string {
  requireAgentId(input.clientTurnId);
  if (input.interruptedTurnId) requireAgentId(input.interruptedTurnId);
  const started = input.trigger === 'companion_start' && input.surface === 'companion' && !input.text && Boolean(input.companionGoal?.trim());
  if ((input.trigger !== undefined && !started) || (!started && !input.text.trim()) || input.text.length > 8000 || !['app', 'companion'].includes(input.surface)
    || (input.screen !== undefined && (typeof input.screen !== 'string' || input.screen.length > 120 || /[\p{Cc}\p{Cf}]/u.test(input.screen)))
    || (input.playback && !input.interruptedTurnId)) throw new AgentStoreFailure('invalid_input');
  // An attached observation is best effort, unlike the new user intent. The store
  // validates it separately so stale/invalid evidence cannot poison every future turn.
  // Keep legacy property order/digests while excluding transport-only evidence.
  const { observation: _observation, cameraFrame: _cameraFrame, ...canonical } = input as BeginAgentTurn & {
    observation?: unknown; cameraFrame?: unknown; clientCapabilities?: Record<string, unknown>;
  };
  if (canonical.clientCapabilities?.camera === 1) {
    const { camera: _camera, ...capabilities } = canonical.clientCapabilities;
    if (Object.keys(capabilities).length) canonical.clientCapabilities = capabilities;
    else delete canonical.clientCapabilities;
  }
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
