import type { WalkSnapshot } from '../../../../modules/walk-session';

export function walkProgress(s: WalkSnapshot) {
  const elapsed = Math.max(0, Math.min(s.elapsed, (10 - s.lap) * 60));
  const lapSeconds = s.lap * 60 + elapsed;
  return { elapsed, lapSeconds, dayTotal: Math.min(1000, s.base + Math.floor(elapsed / 60)),
    result: { score: Math.round(Math.min(1, lapSeconds / 600) * 100), data: { minutos: Math.round(elapsed / 60) } } };
}
