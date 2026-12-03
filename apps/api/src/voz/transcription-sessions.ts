import { randomUUID } from 'node:crypto';
import { ConflictException, HttpException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PerUserLimit } from '../common/per-user-limit.js';
import type { AgentRuntimeSnapshot } from '@mundoazul/shared';

export interface TranscriptionRuntimeBinding { authSessionId: string; runtime: AgentRuntimeSnapshot }

interface Turn {
  binding?: TranscriptionRuntimeBinding;
  owner: string;
  expires: number;
  sequence: number;
  calls: number;
  final: boolean;
  active: AbortController | null;
  timer: ReturnType<typeof setTimeout>;
}
export interface TranscriptionLease {
  binding?: TranscriptionRuntimeBinding;
  signal: AbortSignal;
  abort: () => void;
  close: () => void;
}

/** Una réplica: sin audio almacenado, tres parciales y una final por activación. */
export class TranscriptionSessions {
  private readonly turns = new Map<string, Turn>();
  private readonly limit = new PerUserLimit(30, 600_000, 'Espera un momento antes de volver a hablar.');
  private running = 0;
  constructor(private readonly options: { ttlMs?: number } = {}) {}

  issue(owner: string, binding?: TranscriptionRuntimeBinding) {
    const previous = [...this.turns].find(([, turn]) => turn.owner === owner);
    if (this.turns.size >= 64 && !previous) throw new ServiceUnavailableException('La transcripción está ocupada. Intenta en un momento.');
    this.limit.hit(owner);
    // Retira incluso un DELETE perdido: el nuevo turno invalida el anterior del mismo dueño.
    if (previous) this.remove(previous[0]);
    const id = randomUUID();
    const ttl = this.options.ttlMs ?? 45_000;
    const timer = setTimeout(() => this.remove(id), ttl);
    timer.unref?.();
    this.turns.set(id, { owner, expires: Date.now() + ttl, sequence: -1, calls: 0, final: false, active: null, timer, ...(binding ? { binding } : {}) });
    return { id, expiresInMs: ttl };
  }

  open(owner: string, id: string, sequence: number, final: boolean): TranscriptionLease {
    const turn = this.get(owner, id);
    if (turn.active || sequence <= turn.sequence || turn.final) throw new ConflictException('El turno ya cambió.');
    if (turn.calls >= 4 || (!final && turn.calls >= 3)) throw new HttpException('El turno llegó a su límite.', 429);
    if (this.running >= 8) throw new ServiceUnavailableException('La transcripción está ocupada. Intenta en un momento.');
    const controller = new AbortController();
    turn.sequence = sequence;
    turn.calls += 1;
    turn.final = final;
    turn.active = controller;
    this.running += 1;
    let closed = false;
    return {
      ...(turn.binding ? { binding: turn.binding } : {}),
      signal: controller.signal,
      abort: () => controller.abort(),
      close: () => {
        if (closed) return;
        closed = true;
        this.running -= 1;
        if (turn.active === controller) turn.active = null;
        if (final && this.turns.get(id) === turn) this.remove(id);
      },
    };
  }

  cancel(owner: string, id: string) { this.get(owner, id); this.remove(id); }

  private get(owner: string, id: string): Turn {
    const turn = this.turns.get(id);
    if (turn && turn.expires <= Date.now()) this.remove(id);
    if (!turn || turn.expires <= Date.now() || turn.owner !== owner) throw new NotFoundException('Turno no disponible.');
    return turn;
  }

  private remove(id: string) {
    const turn = this.turns.get(id);
    if (!turn) return;
    this.turns.delete(id);
    clearTimeout(turn.timer);
    turn.active?.abort();
  }
}
