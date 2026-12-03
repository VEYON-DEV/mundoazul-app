import type pg from 'pg';
import type { AgentIdentity } from '../conversation/ports.js';
import { AgentStoreFailure } from '../conversation/ports.js';
import { inAgentTransaction } from './transaction.js';
import { BoundedChannel } from '../engine/bounded-channel.js';

export type BackgroundSignal = { type: 'ready' | 'ping' };
interface Subscription { identity: AgentIdentity; queue: BoundedChannel<BackgroundSignal>; pending: boolean }

/** One LISTEN connection per process. Durable rows, rather than notifications, own delivery truth. */
export class AgentNotifications {
  private connection: pg.PoolClient | undefined;
  private detach: (() => void) | undefined;
  private readonly subscriptions = new Set<Subscription>();
  private reconnect: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private closed = false;
  private starting: Promise<void> | undefined;
  constructor(private readonly pool: pg.Pool, private readonly onError: (code: string) => void) {}

  async start(): Promise<void> {
    if (this.closed) return;
    if (this.starting) return this.starting;
    if (this.connection) return;
    if (this.reconnect) clearTimeout(this.reconnect);
    this.reconnect = undefined;
    this.starting = this.connect().catch(error => {
      this.onError('agent_notifications_unavailable');
      this.retry();
      throw error;
    }).finally(() => { this.starting = undefined; });
    return this.starting;
  }
  private retry(): void {
    if (this.closed || this.reconnect) return;
    const delay = Math.min(30000, 500 * 2 ** Math.min(this.failures++, 6)) + Math.floor(Math.random() * 250);
    this.reconnect = setTimeout(() => {
      this.reconnect = undefined;
      void this.start().catch(() => { /* start owns the next retry. */ });
    }, delay);
  }
  private async connect(): Promise<void> {
    const client = await this.pool.connect();
    if (this.closed) { client.release(); return; }
    const detach = () => {
      client.removeListener('error', failed);
      client.removeListener('end', failed);
      client.removeListener('notification', notified);
    };
    const failed = () => {
      if (this.connection !== client) return;
      this.connection = undefined; this.detach = undefined;
      detach(); client.release(true);
      this.onError('agent_notifications_disconnected');
      // An apparently healthy ping stream must not conceal a dead LISTEN connection.
      for (const subscription of this.subscriptions) subscription.queue.end(new Error('agent_notifications_disconnected'));
      this.retry();
    };
    const notified = (message: pg.Notification) => {
      if (message.channel !== 'mundoazul_agent_events' || !message.payload || message.payload.length > 256) return;
      for (const subscription of this.subscriptions) if (subscription.identity.userId === message.payload) this.ready(subscription);
    };
    this.connection = client; this.detach = detach;
    client.on('error', failed); client.on('end', failed); client.on('notification', notified);
    try { await client.query('LISTEN mundoazul_agent_events'); }
    catch (error) { failed(); throw error; }
    if (this.connection !== client) throw new Error('agent_notifications_disconnected');
    this.failures = 0;
  }
  private ready(subscription: Subscription): void {
    if (subscription.pending) return;
    subscription.pending = true;
    try { subscription.queue.push({ type: 'ready' }); }
    catch (error) { subscription.queue.end(error); }
  }
  private async authorized(identity: AgentIdentity): Promise<void> {
    const valid = await inAgentTransaction(this.pool, identity, async client =>
      (await client.query<{ valid: boolean }>('SELECT agent_runtime.person_session_valid() AS valid')).rows[0]?.valid);
    if (!valid) throw new AgentStoreFailure('lease_lost');
  }
  async *watch(identity: AgentIdentity, signal: AbortSignal): AsyncGenerator<BackgroundSignal> {
    if (this.closed || this.subscriptions.size >= 64 || [...this.subscriptions].filter(item => item.identity.userId === identity.userId).length >= 2) {
      throw new Error('agent_busy');
    }
    const subscription: Subscription = { identity, queue: new BoundedChannel(4), pending: false };
    // Reserve before any await, including connect/authentication.
    this.subscriptions.add(subscription);
    const abort = () => subscription.queue.end();
    signal.addEventListener('abort', abort, { once: true });
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    try {
      await this.start(); signal.throwIfAborted();
      await this.authorized(identity); signal.throwIfAborted();
      heartbeat = setInterval(() => {
        try { subscription.queue.push({ type: 'ping' }); } catch (error) { subscription.queue.end(error); }
      }, 20000);
      const pending = await inAgentTransaction(this.pool, identity, async client => client.query(`SELECT 1
        FROM agent_runtime.job_deliveries d JOIN agent_runtime.job_events e ON e.id=d.event_id
        JOIN agent_runtime.jobs j ON j.id=e.job_id JOIN agent_runtime.conversation_roots r ON r.user_id=d.user_id
        WHERE d.user_id=$1 AND d.channel='avatar_speech' AND d.status='pending' AND j.context_epoch=r.context_epoch LIMIT 1`, [identity.userId]));
      if (pending.rowCount && !signal.aborted) this.ready(subscription);
      for await (const event of subscription.queue) {
        signal.throwIfAborted();
        await this.authorized(identity);
        if (event.type === 'ready') subscription.pending = false;
        yield event;
      }
    } finally {
      if (heartbeat) clearInterval(heartbeat);
      signal.removeEventListener('abort', abort);
      this.subscriptions.delete(subscription); subscription.queue.end();
    }
  }
  async close(): Promise<void> {
    this.closed = true;
    if (this.reconnect) clearTimeout(this.reconnect);
    for (const subscription of this.subscriptions) subscription.queue.end();
    const client = this.connection; this.connection = undefined;
    this.detach?.(); this.detach = undefined;
    // Destroy the dedicated LISTEN socket. Querying after detaching its error handler can
    // turn a database disconnect during shutdown into an unhandled EventEmitter error.
    client?.release(true);
  }
}
