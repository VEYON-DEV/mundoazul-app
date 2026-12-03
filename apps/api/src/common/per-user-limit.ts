import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Límite simple por persona en una ventana de tiempo (en memoria; una réplica).
 * Protege el costo de las IAs y de la voz. Limpia lo viejo en cada uso.
 */
export class PerUserLimit {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly message: string,
  ) {}

  /** Cuenta un uso; lanza 429 si ya llegó al máximo. */
  hit(userId: string): void {
    const now = Date.now();
    const recent = (this.hits.get(userId) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) throw new HttpException(this.message, HttpStatus.TOO_MANY_REQUESTS);
    recent.push(now);
    this.hits.set(userId, recent);
    if (this.hits.size > 10_000) this.prune(now);
  }

  private prune(now: number) {
    for (const [id, times] of this.hits) if (times.every((t) => now - t >= this.windowMs)) this.hits.delete(id);
  }
}
