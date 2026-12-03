interface Subscriber {
  active: boolean;
  pinned: boolean;
  resolve(uri: string): void;
  reject(error: Error): void;
}

interface Job {
  key: string;
  render(): Promise<string>;
  finish?: () => void;
  priority: number;
  persistent: boolean;
  subscribers: Set<Subscriber>;
}

interface Entry {
  uri: string;
  pins: number;
}

export interface PreviewLease {
  uri?: string;
  promise: Promise<string>;
  release(): void;
}

interface JobOptions {
  visible?: boolean;
  persistent?: boolean;
}

/**
 * Serial GPU admission with deduplication, bounded LRU storage and mounted-image pins.
 * Failures are retried a finite number of times: a key that failed `attempts` times, or
 * any key after `burst` failures in a row (a dead native context), is refused without GPU
 * work until `cooldownMs` passes, so remounting portraits never loops on context creation.
 */
export class PreviewCache {
  private readonly entries = new Map<string, Entry>();
  private readonly jobs = new Map<string, Job>();
  private readonly queue: Job[] = [];
  private readonly failures = new Map<string, { count: number; at: number }>();
  private failedInRow = 0;
  private blockedUntil = 0;
  private running = false;
  private cleanupFailures = 0;
  private wakeBackground: (() => void) | undefined;

  get diagnostics() {
    return { cached: this.entries.size, pending: this.jobs.size, running: this.running, cleanupFailures: this.cleanupFailures };
  }

  constructor(private readonly options: {
    remove(uri: string): void;
    idle(): Promise<void>;
    deferBackground?: () => Promise<void>;
    capacity?: number;
    pending?: number;
    attempts?: number;
    burst?: number;
    cooldownMs?: number;
    now?: () => number;
  }) {}

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  /** Too many recent failures for this key, or for the renderer as a whole. */
  private refused(key: string): boolean {
    const now = this.now();
    if (now < this.blockedUntil) return true;
    const failed = this.failures.get(key);
    return Boolean(failed && failed.count >= (this.options.attempts ?? 3) && now - failed.at < (this.options.cooldownMs ?? 60_000));
  }

  private recordFailure(key: string) {
    const now = this.now();
    this.failures.set(key, { count: (this.failures.get(key)?.count ?? 0) + 1, at: now });
    if (++this.failedInRow >= (this.options.burst ?? 4)) {
      this.failedInRow = 0;
      this.blockedUntil = now + (this.options.cooldownMs ?? 60_000);
    }
  }

  acquire(key: string, render: () => Promise<string>, onQueued?: () => () => void, options: JobOptions = {}): PreviewLease {
    let subscriber!: Subscriber;
    const promise = new Promise<string>((resolve, reject) => {
      subscriber = { active: true, pinned: false, resolve, reject };
    });
    const cached = options.persistent ? undefined : this.entries.get(key);
    if (!cached && !this.jobs.has(key) && this.refused(key)) {
      subscriber.reject(new Error('preview_unavailable'));
    } else if (cached) {
      cached.pins++;
      this.entries.delete(key);
      this.entries.set(key, cached);
      subscriber.pinned = true;
      subscriber.resolve(cached.uri);
    } else {
      let job = this.jobs.get(key);
      if (!job && this.jobs.size >= (this.options.pending ?? 64)) {
        subscriber.reject(new Error('preview_queue_full'));
      } else {
        const priority = options.visible === undefined ? 1 : options.visible ? 2 : 0;
        if (!job) {
          job = { key, render, finish: onQueued?.(), priority, persistent: Boolean(options.persistent), subscribers: new Set() };
          this.jobs.set(key, job);
          this.queue.push(job);
        } else {
          job.priority = Math.max(job.priority, priority);
        }
        job.subscribers.add(subscriber);
        if (priority > 0) this.wakeBackground?.();
        void this.pump();
      }
    }
    return {
      uri: cached?.uri,
      promise,
      release: () => {
        if (!subscriber.active) return;
        subscriber.active = false;
        if (subscriber.pinned) {
          const entry = this.entries.get(key);
          if (entry) entry.pins--;
        } else {
          subscriber.reject(new Error('preview_released'));
          const job = this.jobs.get(key);
          job?.subscribers.delete(subscriber);
          // Remove abandoned queued work before it can allocate a model or context.
          const index = job ? this.queue.indexOf(job) : -1;
          if (job && !job.subscribers.size && index !== -1) {
            this.queue.splice(index, 1);
            this.jobs.delete(key);
            job.finish?.();
          }
        }
      },
    };
  }

  private nextJobIndex(): number {
    let best = 0;
    for (let index = 1; index < this.queue.length; index++) {
      if (this.queue[index]!.priority > this.queue[best]!.priority) best = index;
    }
    return best;
  }

  private makeRoom(): boolean {
    if (this.entries.size < (this.options.capacity ?? 64)) return true;
    for (const [key, entry] of this.entries) {
      if (entry.pins) continue;
      this.entries.delete(key);
      this.options.remove(entry.uri);
      return true;
    }
    return false;
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        let index = this.nextJobIndex();
        if (this.queue[index]!.priority === 0 && this.options.deferBackground) {
          // A header can arrive while a card is waiting for its idle slot.
          const visible = new Promise<void>((resolve) => { this.wakeBackground = resolve; });
          try {
            await Promise.race([visible, this.options.deferBackground()]);
          } finally {
            this.wakeBackground = undefined;
          }
          if (!this.queue.length) break;
          index = this.nextJobIndex();
        }
        const job = this.queue.splice(index, 1)[0]!;
        try {
          const uri = await job.render();
          this.failures.delete(job.key);
          this.failedInRow = 0;
          if (job.persistent) {
            for (const subscriber of job.subscribers) subscriber.resolve(uri);
          } else if (!job.subscribers.size || !this.makeRoom()) {
            this.options.remove(uri);
            for (const subscriber of job.subscribers) subscriber.reject(new Error('preview_cache_full'));
          } else {
            this.entries.set(job.key, { uri, pins: job.subscribers.size });
            for (const subscriber of job.subscribers) {
              subscriber.pinned = true;
              subscriber.resolve(uri);
            }
          }
        } catch {
          // Provider/native details never enter product state or logs.
          this.recordFailure(job.key);
          for (const subscriber of job.subscribers) subscriber.reject(new Error('preview_unavailable'));
        } finally {
          this.jobs.delete(job.key);
          job.finish?.();
        }
      }
      try {
        await this.options.idle();
      } catch {
        // Cleanup must not strand new callers or create an unhandled rejection.
        this.cleanupFailures++;
      }
    } finally {
      this.running = false;
      // Acquires during asynchronous context destruction wait for it to finish.
      if (this.queue.length) void this.pump();
    }
  }
}
