import type { AgentPlaybackNotice } from './agent-playback';
import { agentReceipt, type AgentTransport, type AgentReceiptResult } from './assistant-stream';

/** Observations are idempotent. Retry once; a failed observation is also attached to the next user turn. */
export async function sendPlaybackNotice(notice: AgentPlaybackNotice, transport: AgentTransport): Promise<AgentReceiptResult> {
  const interrupted = notice.playback.interrupted;
  const path = interrupted ? `turns/${notice.turnId}/interrupt`
    : notice.deliveryReceiptId ? `deliveries/${notice.deliveryReceiptId}/receipt` : `turns/${notice.turnId}/playback`;
  const body = interrupted || notice.deliveryReceiptId ? { playback: notice.playback } : notice.playback;
  const result = await agentReceipt(path, body, transport);
  return result === 'unknown' ? agentReceipt(path, body, transport) : result;
}
