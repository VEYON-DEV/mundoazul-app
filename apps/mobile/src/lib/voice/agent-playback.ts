import type { AgentEvent, AgentTurnRequest } from '@mundoazul/shared';

export interface SpeechObservation {
  ephemeral?:true;
  turnId?: string;
  started?: () => void;
  progress?: (milliseconds: number) => void;
  unmeasured?: () => void;
  notPlayed?: () => void;
}
type Metadata = Extract<AgentEvent, { type: 'turn' }>;
interface Phrase { text: string; played: number; completed: boolean; unmeasured: boolean; skipped: boolean }
interface Turn { metadata: Metadata; generated: string; phrases: Phrase[]; settled: boolean }
export interface AgentPlaybackNotice { turnId: string; deliveryReceiptId?: string;
  playback: NonNullable<AgentTurnRequest['playback']> }

/** Software playback evidence only. Generated text and wall-clock waits never count as played. */
export class AgentPlaybackLedger {
  private current: Turn | null = null;
  private readonly pending = new Map<string, AgentPlaybackNotice>();
  constructor(private readonly onStarted: (turnId: string) => void = () => {}) {}
  begin(metadata: Metadata): void {
    this.current = metadata.created ? { metadata, generated: '', phrases: [], settled: false } : null;
  }
  text(delta: string): void { if (this.current && !this.current.metadata.ephemeralScreen) this.current.generated = (this.current.generated + delta).slice(0, 8000); }
  pendingTurn(): string | null { return this.current && !this.current.settled ? this.current.metadata.turnId : null; }
  pendingForNextTurn(): AgentPlaybackNotice | undefined { return [...this.pending.values()].at(-1); }
  acknowledge(notice: AgentPlaybackNotice): void {
    if (this.pending.get(notice.turnId) === notice) this.pending.delete(notice.turnId);
  }
  phrase(text: string): { observation: SpeechObservation; complete: (completed: boolean) => void } {
    const owner = this.current;
    if (!owner || owner.settled) return { observation: {}, complete: () => {} };
    const phrase: Phrase = { text: owner.metadata.ephemeralScreen ? '' : text, played: 0, completed: false, unmeasured: false, skipped: false };
    owner.phrases.push(phrase);
    return { observation: {
      ...(owner.metadata.ephemeralScreen ? { ephemeral: true } : {}),
      turnId: owner.metadata.turnId,
      started: () => { if (!owner.settled && this.current === owner) this.onStarted(owner.metadata.turnId); },
      progress: milliseconds => {
        if (!owner.settled && Number.isFinite(milliseconds) && milliseconds >= 0) {
          phrase.played = Math.max(phrase.played, Math.min(600000, Math.round(milliseconds)));
        }
      },
      unmeasured: () => { if (!owner.settled) phrase.unmeasured = true; },
      notPlayed: () => { if (!owner.settled) phrase.skipped = true; },
    }, complete: completed => { if (!owner.settled) phrase.completed = completed; } };
  }
  settle(interrupted: boolean): AgentPlaybackNotice | null {
    const turn = this.current;
    if (!turn || turn.settled) return null;
    turn.settled = true;
    const completed: string[] = [];
    for (const phrase of turn.phrases) { if (!phrase.completed) break; completed.push(phrase.text); }
    const words = completed.join(' ').trim().split(/\s+/).filter(Boolean);
    const pattern = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
    const allPlayed = turn.phrases.every(phrase => phrase.completed);
    const prefix = allPlayed && !interrupted ? turn.generated.trim() : pattern ? new RegExp(`^\\s*${pattern}`, 'u').exec(turn.generated)?.[0].trim() : undefined;
    const skipped = !interrupted && turn.phrases.length > 0 && turn.phrases.every(phrase => phrase.skipped);
    const measured = Math.min(600000, turn.phrases.reduce((total, phrase) => total + phrase.played, 0));
    // Native onDone proves phrase completion but supplies no duration. Preserve both facts.
    const unmeasured = turn.phrases.some(phrase => phrase.unmeasured || phrase.completed && !phrase.played);
    const notice: AgentPlaybackNotice = {
      turnId: turn.metadata.turnId,
      ...(turn.metadata.deliveryReceiptId ? { deliveryReceiptId: turn.metadata.deliveryReceiptId } : {}),
      playback: skipped ? { heardMs: 0, interrupted: false, notPlayed: true } : {
        heardMs: unmeasured ? null : measured,
        interrupted: interrupted || !allPlayed,
        ...(prefix && (unmeasured || measured) ? { completedText: prefix } : {}),
      },
    };
    this.pending.set(notice.turnId, notice);
    while (this.pending.size > 8) this.pending.delete(this.pending.keys().next().value!);
    return notice;
  }
  clear(): void { this.current = null; this.pending.clear(); }
}
