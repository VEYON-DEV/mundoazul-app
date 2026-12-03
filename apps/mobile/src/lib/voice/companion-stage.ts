import { useEffect, useSyncExternalStore } from 'react';

/*
 * Una pantalla que ya muestra a tu personaje en 3D (la rutina del Valle) lo
 * avisa aquí. Mientras tanto, la tarjeta del asistente no abre otro lienzo con
 * su busto: se vuelve compacta y se pone debajo de los controles de esa
 * pantalla, porque el mismo personaje del escenario es el que habla.
 */

export interface CompanionStage {
  /** Dónde empieza la tarjeta, en px desde arriba (debajo de Salir y del micrófono). */
  top: number;
}

let current: CompanionStage | null = null;
const listeners = new Set<() => void>();

function publish(next: CompanionStage | null) {
  current = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** La pantalla que tiene a tu personaje en escena lo anuncia mientras está a la vista. */
export function useCompanionOnStage(stage: CompanionStage | null): void {
  const top = stage?.top;
  useEffect(() => {
    if (top === undefined) return;
    publish({ top });
    return () => publish(null);
  }, [top]);
}

/** El escenario que hay ahora mismo, si alguna pantalla tiene a tu personaje en 3D. */
export function useCompanionStage(): CompanionStage | null {
  return useSyncExternalStore(subscribe, () => current);
}
