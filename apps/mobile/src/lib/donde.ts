import type { IslandId } from '@mundoazul/shared';
import { useSyncExternalStore } from 'react';

/*
 * La isla donde está la persona ahora (la que mira en Mi Mundo). Otras
 * pantallas la usan de fondo, por ejemplo el editor de tu personaje. Aparte,
 * la isla en la que entró (o ninguna): tu personaje la sabe al hablarle.
 */

let current: IslandId = 'ciudad';
const listeners = new Set<() => void>();

export function setCurrentIsland(id: IslandId): void {
  if (id === current) return;
  current = id;
  for (const l of listeners) l();
}

export function useCurrentIsland(): IslandId {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

let inside: IslandId | null = null;
const insideListeners = new Set<() => void>();

export function setInsideIsland(id: IslandId | null): void {
  if (id === inside) return;
  inside = id;
  for (const l of insideListeners) l();
}

export function useInsideIsland(): IslandId | null {
  return useSyncExternalStore(
    (l) => {
      insideListeners.add(l);
      return () => insideListeners.delete(l);
    },
    () => inside,
  );
}
