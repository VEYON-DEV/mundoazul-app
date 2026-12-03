import type { Frame, Point } from './pose';

/*
 * Lo que calma la pose cuadro a cuadro antes de medirla o dibujarla (unos 15
 * cuadros por segundo de ML Kit, que tiemblan): cada punto pasa por un filtro
 * One Euro (Casiez, Roussel y Vogel, CHI 2012: quieto suaviza mucho, rápido
 * casi no retrasa) y «Te veo» cambia solo cuando el cambio dura un poco.
 * Sin dependencias de React Native: se prueba en apps/mobile/test.
 */

const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

/** Filtro One Euro de un número; `t` en milisegundos. */
export class OneEuro {
  private x: number | null = null;
  private dx = 0;
  private t = 0;

  /** `minCutoff` (Hz): suavidad quieto. `beta`: cuánto se abre al moverse rápido. */
  constructor(
    private readonly minCutoff: number,
    private readonly beta: number,
    private readonly dCutoff = 1,
  ) {}

  filter(value: number, t: number): number {
    if (this.x === null) {
      this.x = value;
      this.t = t;
      return value;
    }
    const dt = (t - this.t) / 1000;
    if (dt <= 0) return this.x;
    this.dx += alpha(this.dCutoff, dt) * ((value - this.x) / dt - this.dx);
    this.x += alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (value - this.x);
    this.t = t;
    return this.x;
  }
}

/*
 * Con la escala de toFrame (altos del cuadro), quieto corta a 1 Hz y una mano
 * que cruza medio cuadro por segundo ya pasa a ~3.5 Hz: el conteo no se atrasa.
 */
const MIN_CUTOFF = 1;
const BETA = 5;
/** Un punto entra como visto con 0.5 de seguridad y sale bajo 0.3: el que duda en el borde no parpadea. */
const ON = 0.5;
const OFF = 0.3;
/** Un punto que no llegó en este tiempo vuelve a empezar: no se arrastra desde donde estaba antes. */
const STALE_MS = 500;

interface Track {
  x: OneEuro;
  y: OneEuro;
  on: boolean;
  at: number;
}

/** Suaviza cada punto. En lo que devuelve, `v` es 1 si el punto se ve (con histéresis) y 0 si no. */
export class PoseSmoother {
  private readonly tracks = new Map<number, Track>();

  push(frame: Frame, t: number): Frame {
    const out = new Map<number, Point>();
    for (const p of frame.values()) {
      if (![p.x, p.y, p.v].every(Number.isFinite)) continue;
      let track = this.tracks.get(p.type);
      if (!track || t - track.at > STALE_MS) {
        track = { x: new OneEuro(MIN_CUTOFF, BETA), y: new OneEuro(MIN_CUTOFF, BETA), on: false, at: t };
        this.tracks.set(p.type, track);
      }
      track.on = p.v >= (track.on ? OFF : ON);
      track.at = t;
      out.set(p.type, { type: p.type, x: track.x.filter(p.x, t), y: track.y.filter(p.y, t), v: track.on ? 1 : 0 });
    }
    return out;
  }
}

/**
 * «Te veo» con calma: se enciende cuando lo necesario se ve 300 ms seguidos y
 * se apaga cuando falta 900 ms seguidos (un cuadro malo no lo hace parpadear).
 * null mientras todavía no se sabe.
 */
export class Presence {
  state: boolean | null = null;
  /** Para medir en desarrollo: cuántas veces cambió después de decidirse. */
  flips = 0;
  private pending: boolean | null = null;
  private since = 0;

  constructor(
    private readonly onMs = 300,
    private readonly offMs = 900,
  ) {}

  push(ok: boolean, t: number): boolean | null {
    if (ok === this.state) {
      this.pending = null;
      return this.state;
    }
    if (this.pending !== ok) {
      this.pending = ok;
      this.since = t;
    }
    if (t - this.since >= (ok ? this.onMs : this.offMs)) {
      if (this.state !== null) this.flips += 1;
      this.state = ok;
      this.pending = null;
    }
    return this.state;
  }
}
