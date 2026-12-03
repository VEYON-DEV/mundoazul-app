/*
 * Cómo se leen los dedos sobre el mundo, sin React ni React Native (lo prueba
 * world-gestures.test.ts):
 *
 * - Un dedo: dentro de una isla, arrastrar la gira; en el carrusel, deslizar
 *   y soltar cambia de isla.
 * - Dos dedos: separarlos o juntarlos acerca o aleja; girarlos gira la vista.
 *   Cada uno arranca recién cuando el gesto es claro (un temblor al hacer la
 *   pinza no gira la isla). Un gesto en el que hubo dos dedos nunca cambia de
 *   isla, aunque al levantar los dedos quede un desplazamiento y aunque el
 *   segundo dedo solo se haya apoyado, sin moverse.
 * - Si cambian los dedos (se apoya un tercero, se levanta uno), la medida vuelve
 *   a empezar con el par nuevo: la vista no salta.
 */

export interface TouchPoint {
  identifier: number | string;
  pageX: number;
  pageY: number;
}

/** A quién se le pasan los movimientos (el controlador de la cámara). */
export interface GestureSink {
  drag(dx: number): void;
  pinch(scale: number): void;
  twist(radians: number): void;
}

/** Desde cuánto se toma en serio cada gesto de dos dedos. */
const PINCH_START = 0.05;
const TWIST_START = 0.14;
/** Con los dedos casi juntos la distancia y el ángulo no son confiables. */
const MIN_SPAN = 24;
/** Deslizamiento mínimo (px) para cambiar de isla con un dedo. */
const SWIPE = 40;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class WorldGesture {
  private multi = false;
  private lastDx = 0;
  private pair: { ids: string; dist: number; angle: number } | null = null;
  /** Cuánto se separaron (log) y giraron los dedos antes de que cada gesto arranque. */
  private pending = { scale: 0, angle: 0 };
  private engaged = { pinch: false, twist: false };

  /** Un dedo toca el mundo: empieza un gesto nuevo. */
  begin() {
    this.multi = false;
    this.lastDx = 0;
    this.pair = null;
    this.pending = { scale: 0, angle: 0 };
    this.engaged = { pinch: false, twist: false };
  }

  /** Se apoyó o se levantó un dedo (también el primero): con dos o más, el gesto ya es de dos dedos. */
  touch(touches: readonly TouchPoint[]) {
    if (touches.length >= 2) this.multi = true;
    this.pair = null;
  }

  /** Hubo dos dedos en este gesto. */
  get multiTouch(): boolean {
    return this.multi;
  }

  /** Cada movimiento: `touches` son los dedos apoyados y `dx` el desplazamiento acumulado de un dedo. */
  move(touches: readonly TouchPoint[], dx: number, sink: GestureSink) {
    if (touches.length >= 2) {
      this.multi = true;
      this.lastDx = dx;
      this.twoFingers(touches, sink);
      return;
    }
    this.pair = null;
    // Al levantar uno de los dos dedos, el que queda no arrastra: la vista no salta.
    if (this.multi) {
      this.lastDx = dx;
      return;
    }
    if (dx !== this.lastDx) sink.drag(dx - this.lastDx);
    this.lastDx = dx;
  }

  /** Al soltar o cancelar: 1 siguiente isla, -1 anterior, 0 nada. Un gesto con dos dedos o cancelado nunca cambia. */
  end(dx: number, dy: number, cancelled = false): 1 | -1 | 0 {
    const swipe = !cancelled && !this.multi && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy);
    return swipe ? (dx < 0 ? 1 : -1) : 0;
  }

  private twoFingers(touches: readonly TouchPoint[], sink: GestureSink) {
    // Los dos primeros dedos por orden de llegada: el par no cambia si el sistema reordena la lista.
    const [a, b] = [...touches].sort((x, y) => String(x.identifier).localeCompare(String(y.identifier), 'en', { numeric: true }));
    const dist = Math.hypot(b!.pageX - a!.pageX, b!.pageY - a!.pageY);
    const angle = Math.atan2(b!.pageY - a!.pageY, b!.pageX - a!.pageX);
    const ids = `${a!.identifier}|${b!.identifier}`;
    const last = this.pair;
    this.pair = dist >= MIN_SPAN ? { ids, dist, angle } : null;
    // Otro par de dedos: esta medida es su punto de partida, no un cambio.
    if (!last || !this.pair || last.ids !== ids) return;
    const scale = dist / last.dist;
    const turn = wrap(angle - last.angle);
    this.pending.scale += Math.log(scale);
    this.pending.angle += turn;
    if (!this.engaged.pinch && Math.abs(this.pending.scale) >= PINCH_START) {
      this.engaged.pinch = true;
      sink.pinch(Math.exp(this.pending.scale));
    } else if (this.engaged.pinch) sink.pinch(scale);
    if (!this.engaged.twist && Math.abs(this.pending.angle) >= TWIST_START) {
      this.engaged.twist = true;
      sink.twist(this.pending.angle);
    } else if (this.engaged.twist) sink.twist(turn);
  }
}
