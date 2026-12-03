import { useSyncExternalStore } from 'react';

/*
 * Dónde está el micrófono de la pantalla que se ve. Cada botón del micrófono
 * de una pantalla enfocada se anota aquí con su lugar en la ventana; la tarjeta
 * del asistente se pone al lado sin taparlo y no dibuja otro micrófono encima.
 * Si hay varios, manda el último que se anotó.
 */

export interface MicBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Slot {
  box: MicBox | null;
  measure(): void;
}

export interface MicSlot {
  update(box: MicBox): void;
  remove(): void;
}

const same = (a: MicBox | null, b: MicBox | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

export function createMicAnchors() {
  const slots: Slot[] = [];
  const listeners = new Set<() => void>();
  let current: MicBox | null = null;

  const refresh = () => {
    const next = [...slots].reverse().find((s) => s.box)?.box ?? null;
    if (same(next, current)) return;
    current = next;
    listeners.forEach((l) => l());
  };

  return {
    /** `measure` vuelve a medir el botón y llama a update con su lugar. */
    register(measure: () => void): MicSlot {
      const slot: Slot = { box: null, measure };
      slots.push(slot);
      return {
        update(box) {
          if (!slots.includes(slot) || box.width <= 0 || box.height <= 0) return;
          slot.box = box;
          refresh();
        },
        remove() {
          const i = slots.indexOf(slot);
          if (i === -1) return;
          slots.splice(i, 1);
          refresh();
        },
      };
    },
    /** Lo de alrededor pudo moverse sin que el botón cambie de tamaño: se vuelve a medir. */
    remeasure() {
      for (const s of slots) s.measure();
    },
    current: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const micAnchors = createMicAnchors();

/** El micrófono a la vista ahora mismo, en coordenadas de la ventana. */
export function useMicAnchor(): MicBox | null {
  return useSyncExternalStore(micAnchors.subscribe, micAnchors.current);
}
