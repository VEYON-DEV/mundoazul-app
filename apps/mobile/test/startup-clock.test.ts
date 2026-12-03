import { describe, expect, it } from 'vitest';
import { StartupClock } from '../src/lib/startup/startup-clock';
describe('arranque de marca finito y accesible', () => {
  it('llega al logo final una vez a los ocho segundos activos', () => {
    const c = new StartupClock();
    expect(c.tick(0, false)).toEqual({ frame: 0, complete: false });
    expect(c.tick(4000, false)).toEqual({ frame: 96, complete: false });
    expect(c.tick(8000, false)).toEqual({ frame: 191, complete: true });
  });
  it('el tiempo bloqueado no reinicia ni salta la animación', () => {
    const c = new StartupClock(); c.tick(0, false); c.tick(2000, false); c.suspend();
    expect(c.tick(90_000, false)).toEqual({ frame: 48, complete: false });
    expect(c.tick(91_000, false)).toEqual({ frame: 72, complete: false });
  });
  it('reducido muestra el logo quieto y Omitir nunca vuelve al núcleo', () => {
    const c = new StartupClock();
    expect(c.tick(0, true)).toEqual({ frame: 191, complete: false });
    expect(c.tick(350, true).complete).toBe(true);
    const skipped = new StartupClock(); skipped.skip();
    expect(skipped.tick(0, false)).toEqual({ frame: 191, complete: true });
  });
});
