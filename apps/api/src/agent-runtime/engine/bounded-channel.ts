import { VoiceFailure } from './model.js';

/** One producer/consumer queue. Overflow cancels the turn instead of accumulating seconds of lag. */
export class BoundedChannel<T> implements AsyncIterable<T> {
  private readonly items: T[] = [];
  private wake: (() => void) | undefined;
  private ended = false;
  private failure: Error | undefined;
  constructor(private readonly capacity: number) {}
  push(item: T): void {
    if (this.ended) throw new VoiceFailure('cancelled');
    if (this.items.length >= this.capacity) throw new VoiceFailure('overflow');
    this.items.push(item);
    this.wake?.();
  }
  end(error?: unknown): void {
    this.ended = true;
    if (error !== undefined) this.failure = error instanceof Error ? error : new VoiceFailure('provider_unavailable');
    this.wake?.();
  }
  async *[Symbol.asyncIterator](): AsyncIterator<T> {
    for (;;) {
      const item = this.items.shift();
      if (item !== undefined) { yield item; continue; }
      if (this.ended) { if (this.failure !== undefined) throw this.failure; return; }
      await new Promise<void>(resolve => { this.wake = resolve; });
      this.wake = undefined;
    }
  }
}
