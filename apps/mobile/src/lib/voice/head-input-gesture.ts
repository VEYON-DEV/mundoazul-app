/** Foreground control: same dp/300ms policy as native CompanionHoldGesture. */
export const HOLD_MS = 300;
export type HeadInputEffect = { action: 'BEGIN' | 'END' | 'CANCEL' | 'TOGGLE' | 'DRAG'; dx?: number; dy?: number };
type Phase = 'idle' | 'pressed' | 'armed' | 'dragging' | 'cancelled';

export class HeadInputGesture {
  private phase: Phase = 'idle';
  private cancelToward: 'up' | 'down' = 'up';
  private pressedAt = 0;
  private origin = { x: 0, y: 0 };
  private last = { x: 0, y: 0 };
  constructor(private readonly slop = 8, private readonly cancelDistance = 80) {
    if (!Number.isFinite(slop) || slop <= 0 || !Number.isFinite(cancelDistance) || cancelDistance <= slop) throw new Error('invalid-gesture-distance');
  }
  press(x: number, y: number, now: number, cancelToward: 'up' | 'down' = 'up'): HeadInputEffect[] {
    if (this.phase !== 'idle' || ![x, y, now].every(Number.isFinite)) return [];
    this.phase = 'pressed'; this.pressedAt = now; this.cancelToward = cancelToward;
    this.origin = { x, y }; this.last = { x, y };
    return [];
  }
  advance(now: number): HeadInputEffect[] {
    if (this.phase !== 'pressed' || !Number.isFinite(now) || now - this.pressedAt < HOLD_MS) return [];
    this.phase = 'armed'; return [{ action: 'BEGIN' }];
  }
  move(x: number, y: number, now: number): HeadInputEffect[] {
    if (![x, y, now].every(Number.isFinite) || now < this.pressedAt) return this.cancel();
    const effects = this.advance(now);
    if (this.phase === 'pressed') {
      const dx = x - this.origin.x, dy = y - this.origin.y;
      if (dx * dx + dy * dy > this.slop * this.slop) {
        this.phase = 'dragging'; effects.push({ action: 'DRAG', dx, dy });
      }
    } else if (this.phase === 'dragging') effects.push({ action: 'DRAG', dx: x - this.last.x, dy: y - this.last.y });
    else if (this.phase === 'armed' && (this.cancelToward === 'down' ? y - this.origin.y : this.origin.y - y) >= this.cancelDistance) {
      this.phase = 'cancelled'; effects.push({ action: 'CANCEL' });
    }
    this.last = { x, y }; return effects;
  }
  release(now: number): HeadInputEffect[] {
    if (!Number.isFinite(now) || now < this.pressedAt) return this.cancel();
    const effects = this.advance(now);
    if (this.phase === 'armed') effects.push({ action: 'END' });
    else if (this.phase === 'pressed') effects.push({ action: 'TOGGLE' });
    this.phase = 'idle'; return effects;
  }
  cancel(): HeadInputEffect[] {
    const effects: HeadInputEffect[] = this.phase === 'armed' ? [{ action: 'CANCEL' }] : [];
    this.phase = 'idle'; return effects;
  }
}
