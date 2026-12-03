import { Inject, Injectable, type OnModuleInit, type OnModuleDestroy, Logger } from '@nestjs/common';
import { AGENT_COMPONENTS, type AgentRuntimeComponents } from '../composition.js';

@Injectable()
export class AgentRuntimeLifecycle implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | undefined;
  private sweeping = false;
  constructor(@Inject(AGENT_COMPONENTS) private readonly agent: AgentRuntimeComponents) {}
  async onModuleInit(): Promise<void> {
    void this.agent.notifications.start().catch(() => Logger.warn('agent_notifications_unavailable'));
    this.agent.runner.wake();
    this.timer = setInterval(() => {
      if (this.sweeping) return;
      this.sweeping = true;
      this.agent.runner.wake(); // Runner owns lease recovery; it is throttled even when no jobs are queued.
      void this.agent.jobs.maintenance().catch(() => Logger.warn('agent_maintenance_unavailable'))
        .finally(() => { this.sweeping = false; });
    }, 60000);
    this.timer.unref();
  }
  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.agent.engine.close();
    await this.agent.runner.close();
    await this.agent.notifications.close();
  }
}
