import type { CompanionStatus } from '../../../modules/companion/types';
import type { HeadAppearance } from '../../features/companion3d/head-appearance';

interface HeadPort {
  status(): Promise<CompanionStatus>;
  replaceHead?(id: string, expected: string, revision: string, base64: string): Promise<boolean>;
}
type Result = 'applied' | 'stale' | 'conflict' | 'unavailable';
/** Serializes only geometry replacement, preserving the microphone lease on a lost CAS. */
export class CompanionHeadSync {
  private pending: Promise<unknown> = Promise.resolve();
  constructor(private readonly port: HeadPort) {}
  replace(id: string, head: HeadAppearance, current: () => boolean): Promise<Result> {
    const work = this.pending.catch(() => {}).then(async (): Promise<Result> => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!current()) return 'stale';
        const status = await this.port.status();
        if (!current()) return 'stale';
        if (!status.active || status.sessionId !== id || !status.captureReady || !status.headRevision || !this.port.replaceHead) return 'unavailable';
        const applied = await this.port.replaceHead(id, status.headRevision, head.revision, head.base64);
        if (!current()) return 'stale';
        if (applied) return 'applied';
      }
      return 'conflict';
    });
    this.pending = work;
    return work;
  }
}
