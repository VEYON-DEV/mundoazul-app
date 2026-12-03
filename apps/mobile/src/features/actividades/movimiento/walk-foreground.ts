import type { WalkSession, WalkSnapshot, WalkStart } from '../../../../modules/walk-session';

/** Compatibility for web/iOS: foreground only, never claim lock-screen playback. */
let active: { owner: string; state: WalkSnapshot; since: number } | null = null;
function snapshot(owner: string): WalkSnapshot | null {
  if (!active || active.owner !== owner) return null;
  const s = active.state;
  const elapsed = Math.min((10 - s.lap) * 60, s.elapsed + (s.status === 'caminando' ? (Date.now() - active.since) / 1000 : 0));
  return { ...s, elapsed, status: elapsed >= (10 - s.lap) * 60 ? 'fin' : s.status };
}
export const foregroundWalk: WalkSession = {
  async start(owner, raw) {
    const c = JSON.parse(raw) as WalkStart;
    const s: WalkSnapshot = { id: c.id, day: c.day, base: c.base, lap: c.base % 10, elapsed: 0, status: 'caminando' };
    active = { owner, state: s, since: Date.now() }; return s;
  },
  async status(owner) { return snapshot(owner); },
  async command(owner, id, action) {
    const s = snapshot(owner);
    if (!s || s.id !== id) return null;
    if (action === 'discard') { active = null; return null; }
    const next: WalkSnapshot = { ...s, status: action === 'pause' ? 'pausa' : action === 'resume' ? 'caminando' : 'fin' };
    active = { owner, state: next, since: Date.now() }; return next;
  },
  async policy() {},
  async reconcileOwner(owner) { if (active?.owner !== owner) active = null; },
};
