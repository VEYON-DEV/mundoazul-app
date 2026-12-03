import type pg from 'pg';
import type { AgentIdentity, AgentTurn } from '../conversation/ports.js';
import type { StepTrace } from '../engine/model.js';
import { inAgentTransaction } from './transaction.js';
import { lockedRoot } from './conversation-root.js';

function restrictedPayload(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (key, item: unknown) => {
    if (/^(api_?key|authorization|cookie|password|secret|token|encrypted_content|signature|thought_?signature|inline_?data|file_?data)$/i.test(key)) return '[omitido]';
    if (item && typeof item === 'object' && 'thought' in item && item.thought === true) return { type: 'reasoning', omitted: true };
    if (item && typeof item === 'object' && 'type' in item && ['image', 'input_image', 'image_url', 'thinking',
      'redacted_thinking', 'reasoning', 'file', 'input_file'].includes(String(item.type))) return { type: item.type, omitted: true };
    return item;
  }));
}
/** Bounded optional observation. Exact tool results are persisted separately as execution authority. */
export class AgentTrace implements StepTrace {
  private static lostEvents = 0;
  static get droppedEvents(): number { return AgentTrace.lostEvents; }
  private readonly origin = performance.now();
  private readonly events: { kind: string; step: number | null; elapsed: number; payload: unknown }[] = [];
  private bytes = 0;
  dropped = 0;
  private reportedDrops = 0;
  constructor(private readonly pool: pg.Pool, private readonly identity: AgentIdentity, private readonly turn: AgentTurn,
    private readonly personalContext=false) {}
  record(kind: string, data: unknown, step?: number): void {
    try {
      if (this.events.length >= 250) { this.drop(); return; }
      // La huella del pedido (provider.prefix) son solo HMAC de un proceso y posiciones: no lleva texto de la persona.
      let safe = kind!=='provider.prefix'&&(this.turn.ephemeralScreen||this.personalContext)?{omitted:true,reason:this.turn.ephemeralScreen?'ephemeral_screen_context':'personal_context'}:restrictedPayload(data);
      let bytes = Buffer.byteLength(JSON.stringify(safe));
      if (bytes > 60_000) { safe = { unavailable: true, reason: 'payload_too_large', original_bytes: bytes }; bytes = 100; }
      if (this.bytes + bytes > 256_000) { this.drop(); return; }
      this.bytes += bytes;
      this.events.push({ kind, step: step ?? null, elapsed: Math.max(0, Math.round(performance.now() - this.origin)), payload: safe });
    } catch { this.drop(); }
  }
  private drop(count = 1): void { this.dropped += count; AgentTrace.lostEvents += count; }
  async flush(): Promise<void> {
    if (this.dropped > this.reportedDrops) this.events.push({ kind: 'trace.dropped', step: null,
      elapsed: Math.round(performance.now() - this.origin), payload: { count: this.dropped - this.reportedDrops } });
    this.reportedDrops = this.dropped;
    const pending = this.events.splice(0);
    this.bytes = 0;
    if (!pending.length) return;
    try { await inAgentTransaction(this.pool, this.identity, async client => {
      const root=await lockedRoot(client,this.identity.userId);
      if(root.contextEpoch!==this.turn.contextEpoch)return;
      for (const event of pending) {
        const row = (await client.query<{ id: string }>(`INSERT INTO agent_runtime.trace_events(user_id,turn_id,kind,step,elapsed_ms)
          VALUES($1,$2,$3,$4,$5) RETURNING id`, [this.identity.userId, this.turn.id, event.kind, event.step, event.elapsed])).rows[0]!;
        await client.query('INSERT INTO agent_runtime.trace_payloads(event_id,user_id,payload) VALUES($1,$2,$3)',
          [row.id, this.identity.userId, JSON.stringify(event.payload)]);
      }
    }); } catch (error) { this.drop(pending.length); throw error; }
  }
}
