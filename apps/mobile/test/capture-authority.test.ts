import { describe, expect, it, vi } from 'vitest';
import type { PcmCapture } from '../modules/voice-capture';
import { authorizedCapture } from '../src/lib/voice/capture-authority';

function setup() {
  const native = { start: vi.fn(async () => {}), startForCompanion: vi.fn(async () => {}),
    snapshot: vi.fn(), stop: vi.fn(), cancel: vi.fn(), addListener: vi.fn() };
  let state = { foreground: true, companionSessionId: null as string | null, companionCaptureEpoch: 1 as number | null };
  return { native, set: (next: typeof state) => { state = next; }, capture: authorizedCapture(native as PcmCapture, () => state)! };
}
describe('capture transport uses native companion authority', () => {
  it('uses the existing foreground path without a companion grant', async () => {
    const { capture, native } = setup(); await capture.start('turn');
    expect(native.start).toHaveBeenCalledWith('turn'); expect(native.startForCompanion).not.toHaveBeenCalled();
  });
  it('cannot open background recording without an explicit companion session', async () => {
    const { capture, native, set } = setup(); set({ foreground: false, companionSessionId: null, companionCaptureEpoch: null });
    await expect(capture.start('turn')).rejects.toThrow('capture-foreground-required');
    expect(native.start).not.toHaveBeenCalled(); expect(native.startForCompanion).not.toHaveBeenCalled();
  });
  it('asks the native FGS to authorize the exact current session, including before the app backgrounds', async () => {
    const { capture, native, set } = setup(); set({ foreground: true, companionSessionId: 'current', companionCaptureEpoch: 1 });
    await capture.start('first'); set({ foreground: false, companionSessionId: 'replacement', companionCaptureEpoch: 2 }); await capture.start('second');
    expect(native.startForCompanion.mock.calls).toEqual([['first', 'current', 1], ['second', 'replacement', 2]]);
    expect(native.start).not.toHaveBeenCalled();
  });
  it('never silently drops a missing or stale intent token on a session-authorized capture', async () => {
    const { capture, native, set } = setup();
    for (const epoch of [null, -1, NaN, 1.5]) {
      set({ foreground: false, companionSessionId: 'current', companionCaptureEpoch: epoch });
      await expect(capture.start('turn')).rejects.toThrow('capture-intent-required');
    }
    expect(native.start).not.toHaveBeenCalled(); expect(native.startForCompanion).not.toHaveBeenCalled();
  });
  it('preserves native rejection and fails closed on an older native module', async () => {
    const { capture, native, set } = setup(); set({ foreground: false, companionSessionId: 'expired', companionCaptureEpoch: 1 });
    native.startForCompanion.mockRejectedValueOnce(new Error('capture-owner-required'));
    await expect(capture.start('turn')).rejects.toThrow('capture-owner-required');
    const old = authorizedCapture({ ...native, startForCompanion: undefined } as PcmCapture,
      () => ({ foreground: false, companionSessionId: 'current', companionCaptureEpoch: 1 }))!;
    await expect(old.start('turn')).rejects.toThrow('capture-companion-unavailable');
    expect(native.start).not.toHaveBeenCalled();
  });
});
