import type { MilestoneEntry, MilestoneHistory } from '@mundoazul/shared';
import { describe, expect, it, vi } from 'vitest';
import { bringsNew, MAX_PAGES, readPages, type PageLoader, type PagesRead } from '../src/features/notebook/step-history-pages';

const STEP = '00000000-0000-4000-8000-00000000aaaa';
const entry = (i: number): MilestoneEntry => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  milestoneId: STEP,
  kind: 'activity_record',
  outcome: 'progress',
  note: '',
  createdAt: new Date(Date.UTC(2026, 9, 30) - i * 60_000).toISOString(),
  retractedAt: null,
  activityLogId: null,
});

/** Como el servidor: de 50 en 50, lo más nuevo primero, con un cursor opaco que solo él entiende. */
function server(total: number) {
  const all = Array.from({ length: total }, (_, i) => entry(i));
  const cursors = new Map<string, number>();
  const asked: (string | undefined)[] = [];
  const load = vi.fn<PageLoader>(async (before) => {
    asked.push(before);
    const at = before === undefined ? 0 : cursors.get(before);
    if (at === undefined) throw new Error('cursor desconocido');
    const end = at + 50;
    const next = end < all.length ? `opaco-${Math.random().toString(36).slice(2)}` : null;
    if (next) cursors.set(next, end);
    return { milestoneId: STEP, entries: all.slice(at, end), nextCursor: next } satisfies MilestoneHistory;
  });
  return { all, load, asked };
}
const ids = (list: MilestoneEntry[]) => list.map((e) => e.id);
const signal = () => new AbortController().signal;

describe('step history pages', () => {
  it('in one tap walks past the three pages the sheet already shows and stops on the fourth', async () => {
    const { all, load, asked } = server(300);
    const sheet = new Set(ids(all.slice(0, 150)));

    const read = (await readPages(load, null, signal(), bringsNew(sheet)))!;

    expect(load).toHaveBeenCalledTimes(4);
    expect(asked[0]).toBeUndefined();
    expect(new Set(asked).size).toBe(4);
    expect(read.read).toBe(4);
    expect(ids(read.entries)).toEqual(ids(all.slice(0, 200)));
    expect(read.entries.filter((e) => !sheet.has(e.id))).toEqual(all.slice(150, 200));
    expect(read.next).not.toBeNull();
  });

  it('keeps going from the server cursor, one page per tap once pages bring new entries, until the end', async () => {
    const { all, load, asked } = server(300);
    const seen = new Set(ids(all.slice(0, 150)));
    let next: string | null = null;
    const taps: number[] = [];
    do {
      const read: PagesRead = (await readPages(load, next, signal(), bringsNew(seen)))!;
      for (const e of read.entries) seen.add(e.id);
      taps.push(read.read);
      next = read.next;
    } while (next !== null);

    expect(taps).toEqual([4, 1, 1]);
    expect(new Set(asked).size).toBe(asked.length);
    expect(seen).toEqual(new Set(ids(all)));
  });

  it('never loops: stops at MAX_PAGES while pages bring nothing new, and fails on a repeated cursor', async () => {
    const known = entry(0);
    let n = 0;
    const endless = vi.fn<PageLoader>(async () => ({ milestoneId: STEP, entries: [known], nextCursor: `opaco-${++n}` }));
    const capped = (await readPages(endless, null, signal(), bringsNew(new Set([known.id]))))!;
    expect(endless).toHaveBeenCalledTimes(MAX_PAGES);
    expect(capped).toMatchObject({ read: MAX_PAGES, next: `opaco-${MAX_PAGES}` });

    const stuck = vi.fn<PageLoader>(async () => ({ milestoneId: STEP, entries: [known], nextCursor: 'opaco-igual' }));
    await expect(readPages(stuck, null, signal(), bringsNew(new Set([known.id])))).rejects.toThrow();
    expect(stuck.mock.calls.map(([before]) => before)).toEqual([undefined, 'opaco-igual']);
  });

  it('stops when the server runs out even if nothing was new', async () => {
    const { all, load } = server(80);
    const read = (await readPages(load, null, signal(), bringsNew(new Set(ids(all)))))!;
    expect(load).toHaveBeenCalledTimes(2);
    expect(read).toMatchObject({ read: 2, next: null });
  });

  it('a cancel mid-walk returns nothing and asks no further page; a failed page drops the partial walk', async () => {
    const { all, load } = server(300);
    const sheet = new Set(ids(all.slice(0, 150)));
    const controller = new AbortController();
    const cancelled = vi.fn<PageLoader>(async (before, s) => {
      const page = await load(before, s);
      if (cancelled.mock.calls.length === 2) controller.abort();
      return page;
    });
    expect(await readPages(cancelled, null, controller.signal, bringsNew(sheet))).toBeNull();
    expect(cancelled).toHaveBeenCalledTimes(2);

    const failing = vi.fn<PageLoader>(async (before, s) => {
      if (failing.mock.calls.length === 3) throw new Error('sin red');
      return load(before, s);
    });
    await expect(readPages(failing, null, signal(), bringsNew(sheet))).rejects.toThrow('sin red');
  });

  it('rereads exactly the pages already walked when the notebook changes', async () => {
    const { all, load } = server(300);
    const read = (await readPages(load, null, signal(), (r) => r.read >= 4))!;
    expect(read.read).toBe(4);
    expect(ids(read.entries)).toEqual(ids(all.slice(0, 200)));
  });
});
