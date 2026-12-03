import { describe, expect, it } from 'vitest';
import type { ScreenHint, ScreenObservation } from '@mundoazul/shared';
import { CompanionScreen } from '../src/lib/voice/companion-screen';

const first = '10000000-0000-4000-8000-000000000001';
const second = '10000000-0000-4000-8000-000000000002';
const rect = { left: 840, top: 2050, right: 1040, bottom: 2250 };
const observation = (id = first): ScreenObservation => ({ id, revision: 1, packageName: 'com.whatsapp', windowId: 1, displayId: 0,
  capturedAt: new Date().toISOString(), validForMs: 15000, window: { left: 0, top: 80, right: 1080, bottom: 2320 },
  geometry: { widthPx: 1080, heightPx: 2400, rotation: 0, densityDpi: 420, bars: [], keyboard: null, cutout: [] },
  nodes: [{ alias: 'elemento-1', label: 'Enviar', role: 'Button', clickable: true, editable: false, bounds: rect }] });
const hint = (id = first): ScreenHint => ({ type: 'screen_hint', id: second, observationId: id,
  revision: 1, packageName: 'com.whatsapp', windowId: 1, rect });

describe('companion observation ownership is independent of conversation and capture', () => {
  it('retires only the current visual frame when native invalidates it', () => {
    const screen = new CompanionScreen(), frame = screen.observe(observation())!;
    expect(screen.match(hint())).toBe(frame);
    screen.clear(first);
    expect(screen.match(hint())).toBeNull(); expect(screen.owns(frame)).toBe(false);
  });
  it('does not let an old expiry discard a newer frame and rejects another window or revision', () => {
    const screen = new CompanionScreen(); screen.observe(observation());
    const current = screen.observe(observation(second)); screen.clear(first);
    expect(screen.match(hint(second))).toBe(current);
    expect(screen.match({ ...hint(second), revision: 2 })).toBeNull();
    expect(screen.match({ ...hint(second), windowId: 2 })).toBeNull();
  });
});
