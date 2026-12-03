import { type Frame, P, type Point, RULES, seen } from './pose';
import { HOLD } from './sppb';

/*
 * Lo que la cámara de Mi prueba física puede medir de verdad, cuadro a cuadro (la
 * pose ya suavizada de PoseDuet, ~15 cuadros por segundo; `t` en ms):
 *  - Equilibrio: cuánto tiempo te quedas sin mover los pies. Empieza a contar
 *    cuando te ve de pie y quieto un momento, y para si un tobillo se corre
 *    (un paso) o al llegar a los 10 s. No sabe si los pies están bien puestos
 *    (eso lo enseña tu personaje) ni si te agarraste de algo.
 *  - Silla: cuántas veces te paras (la cadera sube muy por encima de las
 *    rodillas, como en la Rutina) y en cuánto tiempo desde el «¡Ya!».
 * Los 4 metros no se miden con la cámara: desde un celular apoyado no se ve
 * bien dónde está la línea de llegada, así que los cronometra quien acompaña.
 * Las medidas van en largos de torso, como en pose.ts. Sin React Native: se
 * prueba en apps/mobile/test.
 */

/** Quieto este tiempo (de pie y entero): empieza la cuenta del equilibrio. */
export const STILL_MS = 800;
/** Lo que puede correrse un tobillo sin dejar de estar «quieto» antes de empezar (en torsos). */
const SETTLE = 0.1;
/** Un tobillo que se corre más que esto desde que empezó la cuenta es un paso: se movió (en torsos). */
export const STEP = 0.3;
/** Sin ver los pies más que esto, la cámara ya no puede decir nada: lo marca quien acompaña. */
export const LOST_MS = 1500;

const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** De pie y entero: hombros, caderas, rodillas y tobillos a la vista, las rodillas bien bajo la cadera. */
function standing(f: Frame): { torso: number; ankles: [Point, Point] } | null {
  const pts = seen(f, P.shoulderL, P.shoulderR, P.hipL, P.hipR, P.kneeL, P.kneeR, P.ankleL, P.ankleR);
  if (!pts) return null;
  const [sl, sr, hl, hr, kl, kr, al, ar] = pts as [Point, Point, Point, Point, Point, Point, Point, Point];
  const torso = dist(mid(sl, sr), mid(hl, hr));
  if (torso < 0.02) return null;
  const hips = mid(hl, hr), knees = mid(kl, kr), ankles = mid(al, ar);
  // Parado: rodillas casi un torso bajo la cadera y tobillos más abajo (sentado quedan a la par).
  if ((knees.y - hips.y) / torso < 0.6 || ankles.y <= knees.y) return null;
  return { torso, ankles: [al, ar] };
}

export type BalanceState =
  /** Todavía no te ve de pie y entero. */
  | { kind: 'buscando' }
  /** Te ve de pie: espera que te quedes quieto para empezar. */
  | { kind: 'quieto'; since: number }
  | { kind: 'contando'; start: number; seconds: number }
  /** Terminó: los segundos sin mover los pies (10 si aguantó). */
  | { kind: 'fin'; seconds: number; moved: boolean }
  /** Dejó de verte mientras contaba: no se puede saber, lo marca quien acompaña. */
  | { kind: 'perdido'; seconds: number };

/** Cuenta el tiempo que te quedas sin mover los pies, hasta `HOLD` segundos. */
export class BalanceWatch {
  private state: BalanceState = { kind: 'buscando' };
  private anchor: [Point, Point] | null = null;
  private lastSeen: number | null = null;

  get current(): BalanceState {
    return this.state;
  }

  push(f: Frame, t: number): BalanceState {
    const s = this.state;
    if (s.kind === 'fin' || s.kind === 'perdido') return s;
    const body = standing(f);
    if (!body) {
      if (s.kind === 'contando' && this.lastSeen !== null && t - this.lastSeen > LOST_MS) return (this.state = { kind: 'perdido', seconds: s.seconds });
      if (s.kind === 'contando') {
        // Un hueco corto no corta la cuenta; si en él se cumplen los 10 s, aguantó.
        const seconds = Math.min(HOLD, (t - s.start) / 1000);
        return (this.state = seconds >= HOLD ? { kind: 'fin', seconds, moved: false } : { ...s, seconds });
      }
      this.anchor = null;
      return (this.state = { kind: 'buscando' });
    }
    this.lastSeen = t;
    const moved = this.anchor ? Math.max(dist(body.ankles[0], this.anchor[0]), dist(body.ankles[1], this.anchor[1])) / body.torso : Infinity;
    if (s.kind === 'contando') {
      const seconds = Math.min(HOLD, (t - s.start) / 1000);
      if (moved > STEP) return (this.state = { kind: 'fin', seconds, moved: true });
      if (seconds >= HOLD) return (this.state = { kind: 'fin', seconds: HOLD, moved: false });
      return (this.state = { ...s, seconds });
    }
    // Antes de contar: quieto un momento con los pies donde quedaron.
    if (s.kind === 'buscando' || moved > SETTLE) {
      this.anchor = body.ankles;
      return (this.state = { kind: 'quieto', since: t });
    }
    if (t - s.since >= STILL_MS) {
      this.anchor = body.ankles;
      return (this.state = { kind: 'contando', start: t, seconds: 0 });
    }
    return s;
  }
}

export function seatedForChair(frame: Frame): boolean {
  const rule = RULES.sitToStand!;
  const value = rule.measure(frame);
  return value !== null && Number.isFinite(value) && value <= rule.off;
}

export interface ChairState {
  /** Veces que se paró desde el «¡Ya!». */
  stands: number;
  /** Te ve las caderas y las rodillas en este cuadro. */
  visible: boolean;
  /** Segundos desde el «¡Ya!» hasta la última vez que quedó de pie (la de `target`), o null. */
  seconds: number | null;
  /** Dejó de verte un rato: lo que falte lo cuenta quien acompaña. */
  lost: boolean;
}

/** Hasta que no vuelva a verte sentado, una subida no cuenta (un hueco largo corta la que iba). */
const GAP_MS = 700;

/**
 * Cuenta las veces que te paras de la silla, desde sentado, y el tiempo hasta
 * la vez `target` (desde `go`, el «¡Ya!»). Usa la medida de la Rutina: qué tan
 * arriba queda la cadera respecto de las rodillas.
 */
export class ChairWatch {
  private readonly rule = RULES.sitToStand!;
  private state: ChairState = { stands: 0, visible: false, seconds: null, lost: false };
  private armed = false;
  private up = false;
  private lastSeen: number | null = null;

  constructor(
    private readonly go: number,
    private readonly target: number,
  ) {}

  get current(): ChairState {
    return this.state;
  }

  push(f: Frame, t: number): ChairState {
    const s = this.state;
    if (s.seconds !== null || s.lost) return s;
    if (this.lastSeen !== null && t - this.lastSeen > GAP_MS) {
      this.armed = false;
      this.up = false;
    }
    const value = this.rule.measure(f);
    if (value === null || !Number.isFinite(value)) {
      const lost = this.lastSeen !== null ? t - this.lastSeen > LOST_MS : t - this.go > LOST_MS * 2;
      return (this.state = { ...s, visible: false, lost });
    }
    this.lastSeen = t;
    if (!this.armed) {
      // Primero tiene que verte sentado: si empezó de pie, esa no cuenta.
      if (value <= this.rule.off) this.armed = true;
      return (this.state = { ...s, visible: true });
    }
    if (!this.up && value >= this.rule.on) {
      this.up = true;
      const stands = s.stands + 1;
      const seconds = stands >= this.target ? Math.max(0, (t - this.go) / 1000) : null;
      return (this.state = { stands, visible: true, seconds, lost: false });
    }
    if (this.up && value <= this.rule.off) this.up = false;
    return (this.state = { ...s, visible: true });
  }
}
