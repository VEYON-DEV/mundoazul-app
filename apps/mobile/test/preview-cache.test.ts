import { describe, expect, it, vi } from 'vitest';
import { PreviewCache } from '../src/lib/previews/cache';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

async function idle(cache: PreviewCache) {
  await vi.waitFor(() => expect(cache.diagnostics.running).toBe(false));
}

describe('bounded model preview admission', () => {
  it('deduplicates one model and serializes independent GPU jobs', async () => {
    const first = deferred<string>();
    const render = vi.fn(() => first.promise);
    const second = vi.fn(async () => 'b.png');
    const cache = new PreviewCache({ remove: vi.fn(), idle: vi.fn(async () => {}) });
    const a1 = cache.acquire('a', render);
    const a2 = cache.acquire('a', render);
    const b = cache.acquire('b', second);
    expect(render).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    first.resolve('a.png');
    expect(await Promise.all([a1.promise, a2.promise, b.promise])).toEqual(['a.png', 'a.png', 'b.png']);
    a1.release(); a2.release(); b.release();
    await idle(cache);
    expect(cache.diagnostics.cached).toBe(2);
  });

  it('bounds admission and cancels abandoned queued builds before allocation', async () => {
    const first = deferred<string>();
    const skipped = vi.fn(async () => 'never.png');
    const cache = new PreviewCache({ remove: vi.fn(), idle: async () => {}, pending: 2 });
    const a = cache.acquire('a', () => first.promise);
    const b = cache.acquire('b', skipped);
    const c = cache.acquire('c', skipped);
    await expect(c.promise).rejects.toThrow('preview_queue_full');
    const cancelled = expect(b.promise).rejects.toThrow('preview_released');
    b.release();
    await cancelled;
    first.resolve('a.png');
    await a.promise;
    a.release();
    await idle(cache);
    expect(skipped).not.toHaveBeenCalled();
  });

  it('counts pending cache jobs once and releases admission when an unstarted job is cancelled', async () => {
    const gpu = deferred<string>();
    const finish = vi.fn();
    const onQueued = vi.fn(() => finish);
    const cache = new PreviewCache({ remove: vi.fn(), idle: async () => {} });
    const first = cache.acquire('a', () => gpu.promise, onQueued);
    const queued = cache.acquire('b', async () => 'b.png', onQueued);
    const duplicate = cache.acquire('b', async () => 'b.png', onQueued);
    expect(onQueued).toHaveBeenCalledTimes(2);
    const cancelled = Promise.allSettled([queued.promise, duplicate.promise]);
    queued.release();
    expect(finish).not.toHaveBeenCalled();
    duplicate.release();
    expect(finish).toHaveBeenCalledTimes(1);
    await cancelled;
    gpu.resolve('a.png');
    await first.promise;
    expect(finish).toHaveBeenCalledTimes(2);
    const cached = cache.acquire('a', () => gpu.promise, onQueued);
    await cached.promise;
    expect(onQueued).toHaveBeenCalledTimes(2);
    first.release();
    cached.release();
  });

  it('does not cancel another subscriber or retain abandoned in-flight renders', async () => {
    const render = deferred<string>();
    const remove = vi.fn();
    const cache = new PreviewCache({ remove, idle: async () => {} });
    const first = cache.acquire('a', () => render.promise);
    const second = cache.acquire('a', async () => 'wrong.png');
    const cancelled = expect(first.promise).rejects.toThrow('preview_released');
    first.release();
    await cancelled;
    render.resolve('a.png');
    expect(await second.promise).toBe('a.png');
    second.release();
    await idle(cache);
    const next = deferred<string>();
    const abandoned = cache.acquire('x', () => next.promise);
    const abandonedResult = expect(abandoned.promise).rejects.toThrow();
    abandoned.release();
    await abandonedResult;
    next.resolve('abandoned.png');
    await idle(cache);
    expect(remove).toHaveBeenCalledWith('abandoned.png');
  });

  it('evicts only unmounted least-recently-used images and never exceeds capacity', async () => {
    const remove = vi.fn();
    const cache = new PreviewCache({ remove, idle: async () => {}, capacity: 2 });
    const a = cache.acquire('a', async () => 'a.png');
    await a.promise;
    a.release();
    const b = cache.acquire('b', async () => 'b.png');
    await b.promise;
    const c = cache.acquire('c', async () => 'c.png');
    await c.promise;
    expect(remove).toHaveBeenCalledWith('a.png');
    const d = cache.acquire('d', async () => 'd.png');
    await expect(d.promise).rejects.toThrow('preview_cache_full');
    expect(remove).toHaveBeenCalledWith('d.png');
    expect(cache.diagnostics.cached).toBe(2);
    b.release(); c.release();
    await idle(cache);
  });

  it('allows a later retry without caching a native failure', async () => {
    const cache = new PreviewCache({ remove: vi.fn(), idle: async () => {} });
    const failed = cache.acquire('a', async () => { throw new Error('private native detail'); });
    await expect(failed.promise).rejects.toThrow('preview_unavailable');
    failed.release();
    const retry = cache.acquire('a', async () => 'recovered.png');
    expect(await retry.promise).toBe('recovered.png');
    retry.release();
    await idle(cache);
  });

  it('waits for context destruction before admitting a new batch, even after cleanup failure', async () => {
    const closing = deferred<void>();
    const cleanup = vi.fn().mockImplementationOnce(() => closing.promise).mockResolvedValue(undefined);
    const render = vi.fn(async () => 'b.png');
    const cache = new PreviewCache({ remove: vi.fn(), idle: cleanup });
    const a = cache.acquire('a', async () => 'a.png');
    await a.promise;
    a.release();
    const b = cache.acquire('b', render);
    expect(render).not.toHaveBeenCalled();
    closing.reject(new Error('private cleanup detail'));
    expect(await b.promise).toBe('b.png');
    b.release();
    await idle(cache);
    expect(cache.diagnostics.cleanupFailures).toBe(1);
  });

  it('retries a failing model a finite number of times, then refuses it without GPU work until cooldown', async () => {
    let now = 0;
    const render = vi.fn(async () => { throw new Error('private native detail'); });
    const cache = new PreviewCache({ remove: vi.fn(), idle: async () => {}, attempts: 2, burst: 10, cooldownMs: 1000, now: () => now });
    for (let n = 0; n < 4; n++) {
      const lease = cache.acquire('a', render);
      await expect(lease.promise).rejects.toThrow('preview_unavailable');
      lease.release();
      await idle(cache);
    }
    expect(render).toHaveBeenCalledTimes(2);
    now = 1001;
    const later = cache.acquire('a', async () => 'a.png');
    expect(await later.promise).toBe('a.png');
    later.release();
    await idle(cache);
  });

  it('stops admitting every model after a burst of failures (dead native context) until cooldown', async () => {
    let now = 0;
    const cache = new PreviewCache({ remove: vi.fn(), idle: async () => {}, burst: 3, cooldownMs: 500, now: () => now });
    for (const key of ['a', 'b', 'c']) {
      const lease = cache.acquire(key, async () => { throw new Error('context'); });
      await expect(lease.promise).rejects.toThrow('preview_unavailable');
      lease.release();
      await idle(cache);
    }
    const blocked = vi.fn(async () => 'd.png');
    const d = cache.acquire('d', blocked);
    await expect(d.promise).rejects.toThrow('preview_unavailable');
    expect(blocked).not.toHaveBeenCalled();
    now = 600;
    const e = cache.acquire('e', async () => 'e.png');
    expect(await e.promise).toBe('e.png');
    e.release();
    await idle(cache);
  });
});
