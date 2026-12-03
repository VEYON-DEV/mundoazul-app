/** Tiempo activo de una apertura: no se repite al bloquear o reanudar. */
export class StartupClock {
  private elapsed = 0;
  private previous: number | null = null;
  private skipped = false;
  skip(): void { this.skipped = true; }
  suspend(): void { this.previous = null; }
  tick(now: number, reducedMotion: boolean) {
    if (this.previous !== null) this.elapsed += Math.max(0, now - this.previous);
    this.previous = now;
    const complete = this.skipped || this.elapsed >= (reducedMotion ? 350 : 8000);
    return { frame: reducedMotion || complete ? 191 : Math.min(191, Math.floor(this.elapsed * 24 / 1000)), complete };
  }
}
