import { describe, expect, it, vi } from 'vitest';
import { CompanionHeadSync } from '../src/lib/voice/companion-head-sync';
const state = (revision = 'digest-a') => ({ active: true, sessionId: 'session', overlayAllowed: true, reason: 'ready', captureReady: true, headRevision: revision });
const head = { revision: 'compact-a', base64: 'geometry-a' };

describe('companion geometry updates preserve the live session', () => {
  it('serializes changes so the second CAS reads the committed digest', async () => {
    let digest = 'a'; let finish!: () => void;
    const port = { status: vi.fn(async () => state(digest)), replaceHead: vi.fn(async (_id: string, expected: string, revision: string) => {
      expect(expected).toBe(digest);
      if (revision === 'first') await new Promise<void>(resolve => { finish = resolve; });
      digest = revision; return true;
    }) };
    const sync = new CompanionHeadSync(port);
    const first = sync.replace('session', { ...head, revision: 'first' }, () => true);
    const second = sync.replace('session', { ...head, revision: 'second' }, () => true);
    await vi.waitFor(() => expect(port.replaceHead).toHaveBeenCalledTimes(1));
    expect(port.status).toHaveBeenCalledTimes(1);
    finish(); expect(await first).toBe('applied'); expect(await second).toBe('applied');
    expect(port.replaceHead.mock.calls.map(call => call[1])).toEqual(['a', 'first']);
  });
  it('restores the original appearance after a superseded write has already reached native', async () => {
    let revision = 'original', oldCurrent = true; let finish!: () => void;
    const port = { status: vi.fn(async () => state(revision)), replaceHead: vi.fn(async (_id: string, _expected: string, next: string) => {
      revision = next;
      if (next === 'temporary') await new Promise<void>(resolve => { finish = resolve; });
      return true;
    }) };
    const sync = new CompanionHeadSync(port);
    const temporary = sync.replace('session', { ...head, revision: 'temporary' }, () => oldCurrent);
    await vi.waitFor(() => expect(port.replaceHead).toHaveBeenCalledOnce());
    oldCurrent = false;
    const restore = sync.replace('session', { ...head, revision: 'original' }, () => true);
    finish(); expect(await temporary).toBe('stale'); expect(await restore).toBe('applied');
    expect(revision).toBe('original'); expect(port.replaceHead).toHaveBeenCalledTimes(2);
  });
  it('retries a concurrent CAS once with the new strong revision', async () => {
    const port = { status: vi.fn().mockResolvedValueOnce(state('old')).mockResolvedValueOnce(state('new')),
      replaceHead: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true) };
    expect(await new CompanionHeadSync(port).replace('session', head, () => true)).toBe('applied');
    expect(port.replaceHead.mock.calls.map(call => call[1])).toEqual(['old', 'new']);
  });
  it('does not replace after an account changes while status is in flight', async () => {
    let current = true; let resolve!: (value: ReturnType<typeof state>) => void;
    const port = { status: vi.fn(() => new Promise<ReturnType<typeof state>>(done => { resolve = done; })), replaceHead: vi.fn() };
    const result = new CompanionHeadSync(port).replace('session', head, () => current);
    await vi.waitFor(() => expect(port.status).toHaveBeenCalledOnce());
    current = false; resolve(state()); expect(await result).toBe('stale'); expect(port.replaceHead).not.toHaveBeenCalled();
  });
  it('refuses a different or degraded native session', async () => {
    for (const snapshot of [{ ...state(), sessionId: 'other' }, { ...state(), captureReady: false }, { ...state(), active: false }]) {
      const port = { status: vi.fn(async () => snapshot), replaceHead: vi.fn() };
      expect(await new CompanionHeadSync(port).replace('session', head, () => true)).toBe('unavailable');
      expect(port.replaceHead).not.toHaveBeenCalled();
    }
  });
  it('bounds conflicts and a rejected write does not poison the next request', async () => {
    const port = { status: vi.fn(async () => state()), replaceHead: vi.fn().mockResolvedValue(false) };
    const sync = new CompanionHeadSync(port);
    expect(await sync.replace('session', head, () => true)).toBe('conflict'); expect(port.replaceHead).toHaveBeenCalledTimes(2);
    port.replaceHead.mockRejectedValueOnce(new Error('bridge'));
    await expect(sync.replace('session', head, () => true)).rejects.toThrow('bridge');
    port.replaceHead.mockResolvedValue(true);
    expect(await sync.replace('session', head, () => true)).toBe('applied');
  });
});
