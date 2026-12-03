import { afterEach, describe, expect, it, vi } from 'vitest';
import { SceneMusicBus, type MusicPlayer } from '../src/lib/music/music-bus';
function fixture() {
  const players: MusicPlayer[] = [];
  const create = vi.fn(() => {
    const p = { loop: false, volume: 0, play: vi.fn(), pause: vi.fn(), remove: vi.fn() };
    players.push(p); return p;
  });
  return { bus: new SceneMusicBus(create), players, create };
}
afterEach(() => vi.useRealTimers());
describe('música: un dueño, sin fondo ni solapamientos', () => {
  it('cambia escena sin sostener dos reproductores y un release viejo no apaga el nuevo', () => {
    vi.useFakeTimers();
    const f = fixture();
    f.bus.request('world', 'selector', false);
    f.bus.request('activity', 'movimiento', false);
    expect(f.players[0]!.remove).toHaveBeenCalledOnce();
    f.bus.release('world');
    expect(f.players[1]!.remove).not.toHaveBeenCalled();
    f.bus.release('activity');
    expect(f.players[1]!.remove).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('mantiene música por debajo de la voz y solo mutea la captura o el lector', () => {
    vi.useFakeTimers();
    const f = fixture();
    f.bus.request('world', 'mente', false);
    vi.advanceTimersByTime(520);
    expect(f.players[0]!.volume).toBeCloseTo(.08);
    f.bus.request('world', 'mente', 'speech');
    vi.advanceTimersByTime(520);
    expect(f.players[0]!.volume).toBeCloseTo(.05);
    expect(f.players[0]!.pause).not.toHaveBeenCalled();
    f.bus.request('world', 'mente', true);
    vi.advanceTimersByTime(120);
    expect(f.players[0]!.volume).toBe(0);
    expect(f.create).toHaveBeenCalledOnce();
    f.bus.request('world', 'mente', false);
    vi.advanceTimersByTime(520);
    expect(f.players[0]!.volume).toBeCloseTo(.08);
    f.bus.release('world');
  });
  it('una actualización vieja de ducking no sustituye la escena enfocada', () => {
    vi.useFakeTimers();
    const f = fixture();
    f.bus.request('world', 'selector', false);
    f.bus.request('activity', 'tiempo', false);
    f.bus.request('world', 'selector', true);
    expect(f.create.mock.calls).toHaveLength(2);
    f.bus.release('world'); f.bus.release('activity');
  });
});
