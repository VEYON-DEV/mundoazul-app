import { assistantTargetSchema, CAMERA_SCREEN, ISLANDS, type AssistantTarget } from '@mundoazul/shared';
import { cuadernoHref, islaHref, notebookPage } from '../../features/navegacion/destinos';
import type { AccountEntry } from './account-commands';

const ASSISTANT_SCREENS = { mundo: '/mundos', avance: '/premios', yo: '/yo' } as const;
export const CAMERA_ROUTE = CAMERA_SCREEN;

export function assistantDestination(input: AssistantTarget) {
  const target = assistantTargetSchema.parse(input);
  switch (target.kind) {
    case 'companion': return { kind: 'companion' as const };
    case 'activity': return { kind: 'activity' as const, id: target.activityId };
    case 'notebook': return { kind: 'route' as const, href: cuadernoHref(target.page) };
    case 'screen': return { kind: 'route' as const, href: ASSISTANT_SCREENS[target.screen] };
    case 'island':
      if (ISLANDS.find((island) => island.id === target.islandId)?.initialState === 'dormida') {
        throw new Error('Esta isla todavía no está abierta.');
      }
      return { kind: 'island' as const, id: target.islandId, href: islaHref(target.islandId) };
  }
}

export function accountDestination(spot?: AccountEntry) {
  if (spot === undefined) return '/yo';
  if (spot === 'personaje') return '/ropa';
  if (spot === 'tienda') return '/tienda';
  if (spot === 'cuaderno') return '/cuaderno';
  if (spot === 'voz' || spot === 'ritmo' || spot === 'hey') return { pathname: '/voz' as const, params: { spot } };
  return { pathname: '/cuenta' as const, params: { spot: spot === 'borrar' || spot === 'inicio' ? 'datos' : spot } };
}

export function assistantScreen(path: string, page: unknown, inside: string | null) {
  const bookPage = notebookPage(page);
  if (path === '/cuaderno/pagina' && bookPage) return `${path}?page=${bookPage}`;
  if (path === '/pasear' && inside) return `${path}?isla=${inside}`;
  return path;
}
