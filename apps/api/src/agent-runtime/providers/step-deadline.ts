import { VoiceFailure, type LanguageProvider } from '../engine/model.js';
import type { StepTrace } from '../engine/model.js';

/** First output may wait on cold inference; receiving output is different from an idle/broken stream. */
const ANTHROPIC_STEP_DEADLINES = Object.freeze({ firstOutputMs: 25_000, idleMs: 10_000, totalMs: 45_000 });
const OTHER_STEP_DEADLINES = Object.freeze({ firstOutputMs: 5000, idleMs: 5000, totalMs: 5000 });

export function stepDeadline(provider: LanguageProvider, abort: AbortController, trace?: StepTrace) {
  const limits = provider === 'anthropic' ? ANTHROPIC_STEP_DEADLINES : OTHER_STEP_DEADLINES;
  let closed = false; let outputSeen = false;
  const timeout = (phase: 'first_output' | 'stream_idle' | 'total', limitMs: number) => {
    if (closed || abort.signal.aborted) return;
    try { trace?.record('provider.timeout', { source: 'application', provider, phase, limit_ms: limitMs, output_seen: outputSeen }); }
    catch { /* Observation cannot alter cancellation. */ }
    abort.abort(new VoiceFailure('timeout'));
  };
  const total = setTimeout(() => { timeout('total', limits.totalMs); }, limits.totalMs);
  let silence = setTimeout(() => { timeout('first_output', limits.firstOutputMs); }, limits.firstOutputMs);
  return {
    /** Only visible text or a tool stream is progress; hidden thinking never leaks into diagnostics or speech. */
    progress() {
      if (closed || abort.signal.aborted) return;
      outputSeen = true; clearTimeout(silence);
      silence = setTimeout(() => { timeout('stream_idle', limits.idleMs); }, limits.idleMs);
    },
    close() { closed = true; clearTimeout(silence); clearTimeout(total); },
  };
}
