import { randomUUID } from 'node:crypto';
import type { AgentJobHandler, AgentJobKind, AgentJobClaim, AgentJobQueue } from './ports.js';
import { AgentJobFailure } from './failure.js';
import { StepFailure } from '../engine/model.js';

export const AGENT_RUNNER_LIMITS = Object.freeze({ concurrency: 2, claimsPerWake: 20 });

/** Durable queue + coalesced wakeups/next-due timer, not detached untracked promises. */
export class AgentJobRunner {
  readonly owner = randomUUID();
  private readonly active = new Map<string, { abort: AbortController; settled: Promise<void> }>();
  private draining = false;
  private again = false;
  private closed = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastSweep = 0;
  constructor(private readonly store: AgentJobQueue, private readonly handlers: ReadonlyMap<AgentJobKind, AgentJobHandler>,
    private readonly onError: (code: string) => void = () => {}) {}
  wake(): void {
    if (this.closed) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = undefined; }
    if (this.draining) { this.again = true; return; }
    this.draining = true;
    void this.drain().catch(() => {
      this.onError('worker_storage_unavailable');
      if (!this.closed) this.timer = setTimeout(() => this.wake(), 5000);
    }).finally(() => {
      this.draining = false;
      if (this.again && !this.closed) { this.again = false; this.wake(); }
    });
  }
  private async drain(): Promise<void> {
    if (Date.now() - this.lastSweep >= 60000) {
      const started = Date.now();
      await this.store.sweep(); this.lastSweep = started;
    }
    let claims = 0;
    while (!this.closed && this.active.size < AGENT_RUNNER_LIMITS.concurrency && claims++ < AGENT_RUNNER_LIMITS.claimsPerWake) {
      const claim = await this.store.claim(this.owner);
      if (!claim) break;
      const abort = new AbortController();
      const settled = this.execute(claim, abort).finally(() => { this.active.delete(claim.id); this.wake(); });
      this.active.set(claim.id, { abort, settled });
    }
    if (!this.closed && this.active.size < AGENT_RUNNER_LIMITS.concurrency) {
      const next = await this.store.nextDue();
      if (next !== null) this.timer = setTimeout(() => this.wake(), Math.min(2_147_000_000, Math.max(250, next - Date.now())));
    }
  }
  private async execute(claim: AgentJobClaim, abort: AbortController): Promise<void> {
    const timeout = setTimeout(() => abort.abort(new Error('job_timeout')), claim.kind === 'assistant.prepare' ? 50_000 : 20_000);
    let publishing = false;
    try {
      const handler = this.handlers.get(claim.kind);
      if (!handler) { await this.store.fail(claim, 'handler_unavailable', false); return; }
      if (!await this.store.check(claim)) return;
      const output = await handler(claim, abort.signal);
      abort.signal.throwIfAborted();
      publishing = true;
      await this.store.complete(claim, output);
    } catch (error) {
      const code = publishing ? 'publication_failed' : abort.signal.aborted ? 'job_cancelled_or_timeout' : error instanceof AgentJobFailure || error instanceof StepFailure ? error.code : 'job_failed';
      await this.store.fail(claim, code, !publishing && !abort.signal.aborted && error instanceof AgentJobFailure && error.retryable)
        .catch(() => this.onError('job_settlement_unknown'));
    } finally { clearTimeout(timeout); }
  }
  cancel(id: string): void { this.active.get(id)?.abort.abort(new Error('user_cancelled')); }
  async close(): Promise<void> {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    for (const execution of this.active.values()) execution.abort.abort(new Error('worker_shutdown'));
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([Promise.allSettled([...this.active.values()].map(item => item.settled)),
      new Promise<void>(resolve => { timer = setTimeout(resolve, 3000); })]);
    if (timer) clearTimeout(timer);
  }
}
