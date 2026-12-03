import { Readable } from 'node:stream';

export interface ServerAudioOutput { at: Date; firstAudioMs: number }
/** Observe bytes offered to the HTTP stream, never device playback or network delivery. */
export function observeAudioOutput(source: Readable, signal: AbortSignal, started: number,
  save: (observation: ServerAudioOutput) => Promise<void>, failed: () => void): Readable {
  let first: ServerAudioOutput | undefined;
  return Readable.from((async function* () {
    try {
      for await (const chunk of source) {
        signal.throwIfAborted();
        if (!first && chunk.byteLength > 0) first = { at: new Date(), firstAudioMs: Math.max(0, performance.now() - started) };
        yield chunk;
      }
    } finally {
      // Optional telemetry cannot add a database round trip to the first audio byte.
      if (first) void save(first).catch(failed);
    }
  })(), { objectMode: false });
}
