import { describe, expect, it } from 'vitest';
import { HeadInputGesture, HOLD_MS } from '../src/lib/voice/head-input-gesture';

const actions = (effects: ReturnType<HeadInputGesture['release']>) => effects.map(effect => effect.action);
describe('head input uses the same dp and hold policy inside and outside the app', () => {
  it('short tap toggles once and never opens a hold capture', () => {
    const g = new HeadInputGesture(); g.press(30, 50, 0);
    expect(g.advance(HOLD_MS - 1)).toEqual([]);
    expect(actions(g.release(HOLD_MS - 1))).toEqual(['TOGGLE']);
    expect(g.release(HOLD_MS)).toEqual([]);
  });
  it('arms at 300ms, then release ends without a second JS threshold', () => {
    const g = new HeadInputGesture(); g.press(30, 50, 10);
    expect(actions(g.advance(310))).toEqual(['BEGIN']);
    expect(g.advance(311)).toEqual([]);
    expect(actions(g.release(312))).toEqual(['END']);
  });
  it('a delayed timer still begins and ends exactly once on release', () => {
    const g = new HeadInputGesture(); g.press(0, 0, 0);
    expect(actions(g.release(400))).toEqual(['BEGIN', 'END']);
    expect(g.advance(500)).toEqual([]);
  });
  it('movement before arming drags in increments and can never capture', () => {
    const g = new HeadInputGesture(); g.press(30, 50, 0);
    expect(g.move(38, 50, 50)).toEqual([]);
    expect(g.move(39, 50, 60)).toEqual([{ action: 'DRAG', dx: 9, dy: 0 }]);
    expect(g.move(49, 55, 400)).toEqual([{ action: 'DRAG', dx: 10, dy: 5 }]);
    expect(g.release(600)).toEqual([]);
  });
  it('upward cancellation after arming is permanent until a new press', () => {
    const g = new HeadInputGesture(); g.press(20, 150, 0); g.advance(300);
    expect(actions(g.move(20, 70, 310))).toEqual(['CANCEL']);
    expect(g.move(20, 150, 320)).toEqual([]);
    expect(g.release(400)).toEqual([]);
    g.press(0, 0, 500); expect(actions(g.release(520))).toEqual(['TOGGLE']);
  });
  it('can cancel downwards when the head is too close to the top edge', () => {
    const g = new HeadInputGesture(); g.press(20, 30, 0, 'down'); g.advance(300);
    expect(g.move(20, 109, 310)).toEqual([]);
    expect(actions(g.move(20, 110, 320))).toEqual(['CANCEL']);
    expect(g.release(350)).toEqual([]);
    g.press(20, 150, 500); g.advance(800);
    expect(actions(g.move(20, 70, 810))).toEqual(['CANCEL']);
  });
  it('system cancel or unmount never submits held speech', () => {
    const g = new HeadInputGesture(); g.press(20, 150, 0); g.advance(300);
    expect(actions(g.cancel())).toEqual(['CANCEL']);
    expect(g.cancel()).toEqual([]); expect(g.release(400)).toEqual([]);
  });
  it('armed movement never moves the head, and a second pointer cannot restart it', () => {
    const g = new HeadInputGesture(); g.press(0, 150, 0); g.advance(300);
    expect(g.move(50, 150, 350)).toEqual([]);
    g.press(0, 0, 360);
    expect(actions(g.release(380))).toEqual(['END']);
  });
  it('invalid coordinates or clock values fail closed', () => {
    const g = new HeadInputGesture(); expect(g.press(NaN, 0, 0)).toEqual([]);
    expect(g.release(20)).toEqual([]);
    g.press(0, 0, 100); g.advance(400);
    expect(actions(g.move(Infinity, 0, 410))).toEqual(['CANCEL']);
    g.press(0, 0, 500); expect(g.release(400)).toEqual([]);
  });
});
