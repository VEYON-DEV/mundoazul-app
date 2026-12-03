import { EventEmitter } from 'node:events';
import type pg from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentNotifications } from '../src/agent-runtime/postgres/notifications.js';

const identity = { userId: 'owner', sessionId: 'session' };
class Client extends EventEmitter {
  release = vi.fn();
  query = vi.fn(async (sql: string) => {
    if (sql.includes('person_session_valid')) return { rows: [{ valid: true }] };
    if (sql.includes('FROM agent_runtime.job_deliveries')) return { rows: [], rowCount: 0 };
    return { rows: [] };
  });
}
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('durable background readiness listener', () => {
  it('retries repeated connect failures and recovers LISTEN without another lifecycle start', async () => {
    vi.useFakeTimers();
    const listener = new Client();
    const pool = { connect: vi.fn().mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(listener) };
    const notifications = new AgentNotifications(pool as unknown as pg.Pool, vi.fn());
    await expect(notifications.start()).rejects.toThrow('offline');
    await vi.advanceTimersByTimeAsync(1000);
    expect(pool.connect).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(listener.query).toHaveBeenCalledWith('LISTEN mundoazul_agent_events');
    await notifications.close();
    const calls = pool.connect.mock.calls.length;
    await vi.advanceTimersByTimeAsync(120000);
    expect(pool.connect).toHaveBeenCalledTimes(calls);
  });

  it('ends unhealthy streams, preserves foreign listeners and checks durable pending work after reconnect', async () => {
    vi.useFakeTimers();
    const first = new Client(), second = new Client(), transaction = new Client();
    const foreign = vi.fn(); first.on('notification', foreign);
    const pool = { connect: vi.fn().mockResolvedValue(transaction) };
    pool.connect.mockResolvedValueOnce(first);
    const notifications = new AgentNotifications(pool as unknown as pg.Pool, vi.fn());
    await notifications.start();
    const abort = new AbortController(), stream = notifications.watch(identity, abort.signal);
    const waiting = stream.next(); await tick();
    pool.connect.mockResolvedValueOnce(second);
    const failed = expect(waiting).rejects.toThrow('agent_notifications_disconnected');
    first.emit('error', new Error('database restarted')); await failed;
    expect(first.listeners('notification')).toContain(foreign);
    expect(first.release).toHaveBeenCalledWith(true);
    await vi.advanceTimersByTimeAsync(1000);
    transaction.query.mockImplementation(async sql => sql.includes('FROM agent_runtime.job_deliveries')
      ? { rows: [], rowCount: 1 } : { rows: [{ valid: true }] });
    const recovered = notifications.watch(identity, abort.signal);
    expect(await recovered.next()).toEqual({ value: { type: 'ready' }, done: false });
    await recovered.return(); await notifications.close();
  });

  it('closes the dedicated listener without querying a client after removing error handlers', async () => {
    const client = new Client(), pool = { connect: vi.fn(async () => client) };
    const notifications = new AgentNotifications(pool as unknown as pg.Pool, vi.fn());
    await notifications.start();
    client.query.mockImplementation(async sql => {
      if (sql.startsWith('UNLISTEN')) client.emit('error', new Error('socket lost during shutdown'));
      return { rows: [] };
    });
    await expect(notifications.close()).resolves.toBeUndefined();
    expect(client.release).toHaveBeenCalledWith(true);
  });

  it('reserves per-person stream capacity before asynchronous authorization', async () => {
    const client = new Client(), pool = { connect: vi.fn(async () => client) };
    const notifications = new AgentNotifications(pool as unknown as pg.Pool, vi.fn());
    await notifications.start();
    const abort = new AbortController();
    const a = notifications.watch(identity, abort.signal), b = notifications.watch(identity, abort.signal);
    const aNext = a.next(), bNext = b.next();
    await expect(notifications.watch(identity, abort.signal).next()).rejects.toThrow('agent_busy');
    await tick(); abort.abort();
    await Promise.allSettled([aNext, bNext]); await notifications.close();
  });
});
