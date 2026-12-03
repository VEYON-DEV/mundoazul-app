import { useSyncExternalStore } from 'react';
import { parseRoute, routeSearch, type Route } from './route-url';

export type { Route, View } from './route-url';

interface LeaveGuard { blocks: () => boolean; onBlocked: () => void }

let current: Route = parseRoute(window.location.search);
let leaveGuard: LeaveGuard | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

function write(next: Route, mode: 'push' | 'replace', state: unknown) {
  const url = `${window.location.pathname}${routeSearch(next)}`;
  if (mode === 'push') window.history.pushState(state, '', url);
  else window.history.replaceState(state, '', url);
  current = next;
  emit();
}

window.addEventListener('popstate', () => {
  const next = parseRoute(window.location.search);
  if (leaveGuard && current.ver && next.ver !== current.ver && leaveGuard.blocks()) {
    window.history.pushState({ opsDialog: true }, '', `${window.location.pathname}${routeSearch(current)}`);
    leaveGuard.onBlocked();
    return;
  }
  current = next;
  emit();
});

export const useRoute = (): Route => useSyncExternalStore(listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
}, () => current);

export const getRoute = (): Route => current;

/** Cambia la vista o la selección. `push` deja una entrada para Atrás. */
export function navigate(patch: Partial<Route>, mode: 'push' | 'replace' = 'replace') {
  write({ ...current, ...patch }, mode, mode === 'push' ? null : window.history.state);
}

export function openDialog(ver: string, patch: Partial<Route> = {}) {
  write({ ...current, item: null, desde: null, ...patch, ver }, 'push', { opsDialog: true });
}

/** Reemplaza el contenido del diálogo abierto sin apilar otro. */
export function replaceDialog(ver: string, patch: Partial<Route> = {}) {
  write({ ...current, item: null, desde: null, ...patch, ver }, 'replace', window.history.state);
}

export function closeDialog() {
  if (!current.ver) return;
  if ((window.history.state as { opsDialog?: boolean } | null)?.opsDialog) window.history.back();
  else write({ ...current, ver: null, item: null, desde: null }, 'replace', null);
}

export function setLeaveGuard(guard: LeaveGuard | null) { leaveGuard = guard; }
