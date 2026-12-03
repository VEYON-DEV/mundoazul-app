import { describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/env.js';
import { runtimeDefaults } from '../src/agent-runtime/runtime/defaults.js';
import { AgentJobRunner } from '../src/agent-runtime/jobs/runner.js';
import { StepFailure } from '../src/agent-runtime/engine/model.js';
import { AgentJobFailure } from '../src/agent-runtime/jobs/failure.js';
import type { AgentJobClaim, AgentJobQueue } from '../src/agent-runtime/jobs/ports.js';

const claim: AgentJobClaim = { id: 'fake-job', userId: 'person', conversationId: 'root', contextEpoch: 1, originTurnId: null,
  identity: { userId: 'person', sessionId: 'session' }, alias: 'explicacion-1', label: 'Preparación', kind: 'assistant.prepare', payload: {},
  runtime: { digest: 'a'.repeat(64), revision: 1, updated_at: new Date().toISOString(), configuration: runtimeDefaults(loadEnv({
    NODE_ENV: 'test', DATABASE_URL: 'unused', BETTER_AUTH_URL: 'http://localhost:3100', BETTER_AUTH_SECRET: 'x'.repeat(32) })) },
  owner: 'fake-worker', attempt: 1, maxAttempts: 2 };
const queue = () => ({ sweep: vi.fn(async () => {}), claim: vi.fn<AgentJobQueue['claim']>().mockResolvedValueOnce(claim).mockResolvedValue(null),
  check: vi.fn(async () => true), complete: vi.fn(async () => true), fail: vi.fn(async () => {}), nextDue: vi.fn(async () => null) });

describe('background runner paid replay boundaries', () => {
  it('recovers idle leases on consecutive minute ticks even when sweeping takes time', async () => {
    vi.useFakeTimers();
    const store = queue(); store.claim.mockReset().mockResolvedValue(null);
    store.sweep.mockImplementation(async () => { await new Promise(resolve => setTimeout(resolve, 100)); });
    const runner = new AgentJobRunner(store, new Map());
    try {
      runner.wake(); await vi.advanceTimersByTimeAsync(100);
      await vi.advanceTimersByTimeAsync(59900); runner.wake(); await vi.advanceTimersByTimeAsync(100);
      expect(store.sweep).toHaveBeenCalledTimes(2);
    } finally { await runner.close(); vi.useRealTimers(); }
  });

  it('never re-executes successful provider work because publication failed', async () => {
    const store = queue(); store.complete.mockRejectedValueOnce(new Error('database publication outcome unknown'));
    const handler = vi.fn(async () => ({ result: 'Resultado ya generado.' }));
    const runner = new AgentJobRunner(store, new Map([['assistant.prepare', handler]])); runner.wake();
    await vi.waitFor(() => expect(store.fail).toHaveBeenCalledWith(claim, 'publication_failed', false));
    expect(handler).toHaveBeenCalledTimes(1); await runner.close();
  });
  it('never retries an invalid paid output implicitly', async () => {
    const store = queue(); const handler = vi.fn(async () => { throw new AgentJobFailure('invalid_output', false); });
    const runner = new AgentJobRunner(store, new Map([['assistant.prepare', handler]])); runner.wake();
    await vi.waitFor(() => expect(store.fail).toHaveBeenCalledWith(claim, 'invalid_output', false));
    expect(handler).toHaveBeenCalledTimes(1); await runner.close();
  });
  it('preserves a provider failure code without making it retryable', async () => {
    const store = queue(), handler = vi.fn(async () => { throw new StepFailure('overflow'); });
    const runner = new AgentJobRunner(store, new Map([['assistant.prepare', handler]])); runner.wake();
    await vi.waitFor(() => expect(store.fail).toHaveBeenCalledWith(claim, 'overflow', false));
    await runner.close();
  });
  it('retries only a domain failure explicitly classified as retryable', async () => {
    const store = queue(); const handler = vi.fn(async () => { throw new AgentJobFailure('incomplete_source', true); });
    const runner = new AgentJobRunner(store, new Map([['assistant.prepare', handler]])); runner.wake();
    await vi.waitFor(() => expect(store.fail).toHaveBeenCalledWith(claim, 'incomplete_source', true));
    await runner.close();
  });
});
