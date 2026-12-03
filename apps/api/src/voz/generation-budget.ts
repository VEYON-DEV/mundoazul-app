/** Cuenta únicamente la espera del proveedor; la contrapresión del cliente no consume ese plazo. */
export class GenerationBudget {
  readonly signal: AbortSignal;
  private readonly deadline = new AbortController();

  constructor(parent: AbortSignal, private remainingMs: number) {
    this.signal = AbortSignal.any([parent, this.deadline.signal]);
  }

  async run<T>(operation: () => Promise<T>): Promise<T> {
    if (this.remainingMs <= 0) this.expire();
    this.signal.throwIfAborted();
    const started = performance.now();
    const timer = setTimeout(() => this.expire(), this.remainingMs);
    try {
      const value = await operation();
      this.signal.throwIfAborted();
      return value;
    } finally {
      clearTimeout(timer);
      this.remainingMs -= Math.max(0, performance.now() - started);
    }
  }

  private expire() { this.deadline.abort(new Error('El proveedor de voz agotó su tiempo de respuesta.')); }
}
