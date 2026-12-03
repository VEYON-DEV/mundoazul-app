/** Solo una explicación vigente puede habilitar la demostración. */
export class RoutineSpeech {
  private generation = 0;
  private cancelPending: (() => void) | null = null;

  cancel(): void {
    this.generation += 1;
    this.cancelPending?.();
    this.cancelPending = null;
  }

  async explain(say: () => Promise<boolean>, onComplete: () => void, waiting?: Promise<unknown>): Promise<boolean> {
    this.cancel();
    const id = this.generation;
    let cancel!: () => void;
    const interrupted = new Promise<boolean>((resolve) => { cancel = () => resolve(false); });
    this.cancelPending = cancel;
    // Un puente nativo bloqueado ofrece salida manual; nunca acredita el final del audio.
    const timer = setTimeout(() => {
      if (id === this.generation) this.generation += 1;
      cancel();
    }, 90_000);
    const narration = async () => {
      if (waiting) await waiting.catch(() => undefined);
      if (id !== this.generation) return false;
      try { return await say(); } catch { return false; }
    };
    try {
      const completed = await Promise.race([narration(), interrupted]);
      if (id !== this.generation) return false;
      if (completed) onComplete();
      return completed;
    } finally {
      clearTimeout(timer);
      if (this.cancelPending === cancel) this.cancelPending = null;
    }
  }
}
