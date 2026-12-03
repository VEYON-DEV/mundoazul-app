import { Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { NoticeSender } from './notice-sender.js';

/** Cada 30 s busca avisos vencidos. Una vuelta no empieza mientras la anterior sigue enviando. */
export class NoticeLifecycle implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | undefined;
  private sweeping = false;
  constructor(private readonly sender: NoticeSender, private readonly every = 30_000) {}
  onModuleInit(): void {
    this.timer = setInterval(() => {
      if (this.sweeping) return;
      this.sweeping = true;
      void this.sender.sweep()
        .then(r => { if (r.sent || r.missed || r.gone || r.retry) Logger.log(`avisos sent=${r.sent} missed=${r.missed} gone=${r.gone} retry=${r.retry}`, 'Avisos'); })
        .catch(() => Logger.warn('avisos_sweep_failed', 'Avisos'))
        .finally(() => { this.sweeping = false; });
    }, this.every);
    this.timer.unref();
  }
  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
