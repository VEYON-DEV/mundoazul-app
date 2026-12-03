import type { ExerciseMove } from '../../../world/person-anim';

/*
 * Contar repeticiones mirando la pose de la persona (33 puntos de ML Kit,
 * coordenadas 0..1 con y hacia abajo). Cada ejercicio tiene una medida simple
 * (cuánto sube la rodilla, qué tan arriba están las manos…) y dos umbrales:
 * la repetición se cuenta al pasar `on` y no vuelve a contarse hasta bajar de
 * `off` (histéresis), así un temblor no suma dos veces.
 * Las medidas van en "largos de torso" para que no dependan de la distancia a
 * la cámara. Sin dependencias de React Native: se prueba en apps/mobile/test.
 */

/** Número de cada punto del cuerpo (igual en ML Kit y MediaPipe). */
export const P = {
  nose: 0,
  shoulderL: 11,
  shoulderR: 12,
  elbowL: 13,
  elbowR: 14,
  wristL: 15,
  wristR: 16,
  hipL: 23,
  hipR: 24,
  kneeL: 25,
  kneeR: 26,
  ankleL: 27,
  ankleR: 28,
} as const;

export interface Point {
  type: number;
  x: number;
  y: number;
  /** Seguridad de que el punto está dentro del cuadro (0..1). */
  v: number;
}

/** Los puntos de un cuadro, por número. */
export type Frame = ReadonlyMap<number, Point>;

/**
 * La cámara manda x en anchos del cuadro e y en altos (480×640 de pie): con
 * `size`, x pasa a altos del cuadro, así un ángulo o una distancia en diagonal
 * miden lo mismo con el celular de pie o acostado.
 */
export const toFrame = (points: readonly Point[], size?: { width: number; height: number }): Frame => {
  const k = size && size.width > 0 && size.height > 0 ? size.width / size.height : 1;
  return new Map(points.map((p) => [p.type, k === 1 ? p : { ...p, x: p.x * k }]));
};

const SEEN = 0.5;

/** Los puntos pedidos, solo si se ven bien todos. */
export function seen(f: Frame, ...types: number[]): Point[] | null {
  const out: Point[] = [];
  for (const t of types) {
    const p = f.get(t);
    if (!p || ![p.x, p.y, p.v].every(Number.isFinite) || p.v < SEEN) return null;
    out.push(p);
  }
  return out;
}

const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Largo del torso (de hombros a caderas): la regla para medir. */
function torso(f: Frame): number | null {
  const pts = seen(f, P.shoulderL, P.shoulderR, P.hipL, P.hipR);
  if (!pts) return null;
  const [sl, sr, hl, hr] = pts as [Point, Point, Point, Point];
  const t = dist(mid(sl, sr), mid(hl, hr));
  return t > 0.02 ? t : null;
}

/** La mayor de las dos medidas que se vean (una pierna u otra). */
const best = (...values: (number | null)[]): number | null => {
  const ok = values.filter((v): v is number => v !== null);
  return ok.length ? Math.max(...ok) : null;
};

/** Cuánto sube b por encima de a, en largos de torso (negativo si queda debajo). */
function rise(f: Frame, a: number, b: number): number | null {
  const t = torso(f);
  const pts = seen(f, a, b);
  return t && pts ? (pts[0]!.y - pts[1]!.y) / t : null;
}

export interface RepRule {
  /** Medida del cuadro, o null si no se ve lo necesario. */
  measure(f: Frame): number | null;
  on: number;
  off: number;
  /** Lo que tiene que verse para medir bien (los dos lados): con eso se dice «Te veo». */
  needs: readonly number[];
}

const TORSO = [P.shoulderL, P.shoulderR, P.hipL, P.hipR] as const;

/*
 * Reglas de movimiento observable. La cámara no mide respiración. Los umbrales
 * con x (brazos, pierna al costado) se pasaron a la escala nueva de toFrame con
 * el cuadro de pie de 3:4: cuentan igual que antes en ese cuadro.
 */
export const RULES: Partial<Record<ExerciseMove, RepRule>> = {
  // Marcha sentado: cuánto sube cada rodilla por encima de la cadera.
  seatedMarch: {
    measure: (f) => best(rise(f, P.hipL, P.kneeL), rise(f, P.hipR, P.kneeR)),
    on: 0.12,
    off: 0.03,
    needs: [...TORSO, P.kneeL, P.kneeR],
  },
  // Brazos: hombros y manos bastan; no exige ver piernas/caderas.
  armRaise: {
    measure: (f) => {
      const pts = seen(f, P.shoulderL, P.shoulderR, P.wristL, P.wristR);
      if (!pts) return null;
      const [sl, sr, wl, wr] = pts as [Point, Point, Point, Point];
      const width = dist(sl, sr);
      return width > 0.02 ? (mid(sl, sr).y - mid(wl, wr).y) / width : null;
    },
    on: 1.2,
    off: 0.25,
    needs: [P.shoulderL, P.shoulderR, P.wristL, P.wristR],
  },
  // Estira la rodilla: el tobillo sube hasta cerca de la altura de la rodilla. Sentado
  // descansa ~0.85 torsos más abajo; con la pierna recta adelante, casi a su altura. La
  // altura no cambia al girar, así cuenta igual de frente que de costado (de frente el
  // ángulo de la rodilla se ve casi recto aunque esté doblada, y nunca contaba).
  kneeExtension: {
    measure: (f) => best(rise(f, P.kneeL, P.ankleL), rise(f, P.kneeR, P.ankleR)),
    on: -0.45,
    off: -0.68,
    needs: [...TORSO, P.kneeL, P.kneeR, P.ankleL, P.ankleR],
  },
  // Sentarse y pararse: qué tan arriba está la cadera respecto de las rodillas.
  sitToStand: {
    measure: (f) => {
      const t = torso(f);
      const pts = seen(f, P.hipL, P.hipR, P.kneeL, P.kneeR);
      if (!t || !pts) return null;
      const [hl, hr, kl, kr] = pts as [Point, Point, Point, Point];
      return (mid(kl, kr).y - mid(hl, hr).y) / t;
    },
    on: 0.6,
    off: 0.25,
    needs: [...TORSO, P.kneeL, P.kneeR],
  },
  // Abre las rodillas: distancia entre rodillas comparada con la de las caderas.
  seatedHipAbduction: {
    measure: (f) => {
      const pts = seen(f, P.hipL, P.hipR, P.kneeL, P.kneeR);
      if (!pts) return null;
      const [hl, hr, kl, kr] = pts as [Point, Point, Point, Point];
      const hips = dist(hl, hr);
      return hips > 0.01 ? dist(kl, kr) / hips : null;
    },
    on: 1.6,
    off: 1.2,
    needs: [P.hipL, P.hipR, P.kneeL, P.kneeR],
  },
  // Pierna al costado: cuánto se separa el tobillo de la cadera hacia el lado.
  sideLegRaise: {
    measure: (f) => {
      const t = torso(f);
      if (!t) return null;
      const side = (hip: number, ankle: number) => {
        const pts = seen(f, hip, ankle);
        return pts ? Math.abs(pts[1]!.x - pts[0]!.x) / t : null;
      };
      return best(side(P.hipL, P.ankleL), side(P.hipR, P.ankleR));
    },
    on: 0.34,
    off: 0.15,
    needs: [...TORSO, P.ankleL, P.ankleR],
  },
};

/** Qué falta para verte: nada (null), todo, la cabeza y los hombros, las manos o las piernas. */
export type Missing = 'todo' | 'cabeza' | 'manos' | 'piernas';

const LEGS: readonly number[] = [P.hipL, P.hipR, P.kneeL, P.kneeR, P.ankleL, P.ankleR];
const HEAD: readonly number[] = [P.nose, P.shoulderL, P.shoulderR];

/** Lo primero que hay que acomodar para que se vea `needs`; las piernas primero (casi siempre falta alejarse). */
export function missing(f: Frame, needs: readonly number[]): Missing | null {
  const absent = needs.filter((t) => !seen(f, t));
  if (!absent.length) return null;
  if (absent.length === needs.length) return 'todo';
  if (absent.some((t) => LEGS.includes(t))) return 'piernas';
  return absent.some((t) => HEAD.includes(t)) ? 'cabeza' : 'manos';
}

/** Lo que tiene que verse antes de empezar: lo de todos los ejercicios que se cuentan, y la cabeza. */
export function framingNeeds(moves: readonly ExerciseMove[]): number[] {
  return [...new Set([P.nose, ...moves.flatMap((m) => RULES[m]?.needs ?? [])])];
}

export interface RepState {
  reps: number;
  /** Se ve lo necesario para este ejercicio (en este cuadro). */
  visible: boolean;
  /** Está en la parte alta del movimiento. */
  up: boolean;
}

/**
 * Lo que puede faltar la pose (un cuadro borroso, una mano que tapa la rodilla)
 * sin perder la repetición en curso. Más que esto ya no es la misma subida.
 */
export const GAP_MS = 700;

/** Cuenta repeticiones cuadro a cuadro con una regla; `t` en milisegundos. */
export class RepCounter {
  private state: RepState = { reps: 0, visible: false, up: false };
  private armed = false;
  private lastSeen: number | null = null;
  /** Para medir en desarrollo: huecos que no cortaron nada y subidas que se perdieron por uno largo. */
  bridged = 0;
  dropped = 0;

  constructor(private readonly rule: RepRule) {}

  /** Una pausa o pérdida de pose obliga a observar de nuevo el inicio. */
  suspend(): void {
    this.armed = false;
    this.lastSeen = null;
    this.state = { ...this.state, visible: false, up: false };
  }

  push(frame: Frame, t: number): RepState {
    if (this.lastSeen !== null && t - this.lastSeen > GAP_MS) {
      if (this.state.up) this.dropped += 1;
      this.suspend();
    }
    const value = this.rule.measure(frame);
    if (value === null || !Number.isFinite(value)) return (this.state = { ...this.state, visible: false });
    if (this.lastSeen !== null && !this.state.visible) this.bridged += 1;
    this.lastSeen = t;
    const { reps, up } = this.state;
    if (!this.armed) {
      if (value <= this.rule.off) this.armed = true;
      return (this.state = { reps, visible: true, up: false });
    }
    if (!up && value >= this.rule.on) return (this.state = { reps, visible: true, up: true });
    if (up && value <= this.rule.off) return (this.state = { reps: reps + 1, visible: true, up: false });
    return (this.state = { reps, visible: true, up });
  }
}
