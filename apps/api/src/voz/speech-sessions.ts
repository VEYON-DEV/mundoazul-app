import { randomUUID } from 'node:crypto';
import type { VoicePersona } from '@mundoazul/shared';
import type { AgentRuntimeSnapshot } from '@mundoazul/shared';
import { ConflictException, GoneException, HttpException, HttpStatus, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PerUserLimit } from '../common/per-user-limit.js';

interface Session {
  binding?: SpeechRuntimeBinding;
  userId: string;
  text: string;
  voice: VoicePersona;
  expiresAt: number;
  reads: number;
  timer: ReturnType<typeof setTimeout>;
  active: AbortController | null;
}

interface SessionOptions {
  ttlMs?: number;
  maxPending?: number;
  maxPerUser?: number;
  maxReads?: number;
  activeTtlMs?: number;
}

export interface SpeechLease {
  binding?: SpeechRuntimeBinding;
  text: string;
  voice: VoicePersona;
  signal: AbortSignal;
  abort: () => void;
  close: () => void;
}
export interface SpeechRuntimeBinding { authSessionId: string; runtime: AgentRuntimeSnapshot; turnId?: string }

/** Direcciones temporales para un reproductor GET, siempre sujetas a sesión y dueño. */
export class SpeechSessions {
  private readonly sessions = new Map<string, Session>();
  private readonly issuance = new PerUserLimit(150, 600_000, 'Espera un momento antes de pedir más audios.');
  private readonly options: Required<SessionOptions>;

  constructor(options: SessionOptions = {}) {
    this.options = { ttlMs: 60_000, activeTtlMs: 120_000, maxPending: 512, maxPerUser: 8, maxReads: 3, ...options };
  }

  issue(userId: string, text: string, voice: VoicePersona = 'predeterminada', binding?: SpeechRuntimeBinding): { id: string; expiresInMs: number; voice: VoicePersona } {
    this.issuance.hit(userId);
    if (this.sessions.size >= this.options.maxPending) throw new ServiceUnavailableException('La voz está ocupada. Intenta en un momento.');
    let owned = 0;
    for (const session of this.sessions.values()) if (session.userId === userId) owned += 1;
    if (owned >= this.options.maxPerUser) throw new HttpException('Ya tienes varios audios pendientes.', HttpStatus.TOO_MANY_REQUESTS);
    const id = randomUUID();
    const timer = setTimeout(() => this.remove(id), this.options.ttlMs);
    timer.unref?.();
    this.sessions.set(id, { userId, text, voice, expiresAt: Date.now() + this.options.ttlMs, reads: 0, timer, active: null, ...(binding ? { binding } : {}) });
    return { id, expiresInMs: this.options.ttlMs, voice };
  }

  peek(userId: string, id: string): void {
    this.get(userId, id);
  }

  open(userId: string, id: string): SpeechLease {
    const session = this.get(userId, id);
    if (session.active) throw new ConflictException('Este audio ya se está reproduciendo.');
    if (session.reads >= this.options.maxReads) throw new GoneException('Pide el audio otra vez.');
    session.reads += 1;
    const controller = new AbortController();
    session.active = controller;
    clearTimeout(session.timer);
    session.timer = setTimeout(() => this.remove(id), this.options.activeTtlMs);
    session.timer.unref?.();
    return {
      ...(session.binding ? { binding: session.binding } : {}),
      text: session.text,
      voice: session.voice,
      signal: controller.signal,
      abort: () => controller.abort(),
      close: () => {
        if (session.active !== controller || this.sessions.get(id) !== session) return;
        session.active = null;
        clearTimeout(session.timer);
        if (session.expiresAt <= Date.now()) this.remove(id);
        else {
          session.timer = setTimeout(() => this.remove(id), session.expiresAt - Date.now());
          session.timer.unref?.();
        }
      },
    };
  }

  cancel(userId: string, id: string): void {
    this.get(userId, id);
    this.remove(id);
  }

  private get(userId: string, id: string): Session {
    const session = this.sessions.get(id);
    const expired = session && !session.active && session.expiresAt <= Date.now();
    if (expired) this.remove(id);
    if (!session || expired || session.userId !== userId) throw new NotFoundException('Audio no disponible.');
    return session;
  }

  private remove(id: string) {
    const session = this.sessions.get(id);
    if (!session) return;
    this.sessions.delete(id);
    clearTimeout(session.timer);
    session.active?.abort();
  }
}
