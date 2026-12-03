import { ACTIVITY_IDS, ISLAND_IDS, NOTEBOOK_PAGES, type IslandId, type NotebookPage } from '@mundoazul/shared';
import type { Href, router } from 'expo-router';

export const TAB_NAMES = ['hoy', 'mundos', 'cuaderno', 'yo'] as const;
export type AppTab = (typeof TAB_NAMES)[number];
export type ActivityOrigin = 'hoy' | 'pasear' | 'cuaderno' | `cuaderno:${NotebookPage}` | `isla:${IslandId}`;

function esPestana(href: Href): href is `/${AppTab}` {
  return TAB_NAMES.some((tab) => href === `/${tab}`);
}

// Expo Router 58 usa esta opción para enlaces nativos. Reutiliza tanto (app)
// como (tabs), incluso desde una actividad del Stack raíz.
const reutilizarDestino: Parameters<typeof router.navigate>[1] & { __internal__popToNavigator: true } = {
  __internal__popToNavigator: true,
};

export function irAPestana(navigation: Pick<typeof router, 'navigate'>, href: `/${AppTab}`) {
  navigation.navigate(href, reutilizarDestino);
}

export function abrirDestino(navigation: Pick<typeof router, 'navigate'>, href: Href) {
  if (esPestana(href)) {
    irAPestana(navigation, href);
  } else if (href === '/tienda' || href === '/premios') {
    navigation.navigate(href, reutilizarDestino);
  } else {
    navigation.navigate(href);
  }
}

export function islandId(value: unknown): IslandId | undefined {
  return ISLAND_IDS.find((id) => id === value);
}

export function notebookPage(value: unknown): NotebookPage | undefined {
  return NOTEBOOK_PAGES.find((page) => page === value);
}

export function islaHref(id: IslandId) {
  return { pathname: '/isla/[id]' as const, params: { id } };
}

export function cuadernoHref(page: NotebookPage) {
  return { pathname: '/cuaderno/pagina' as const, params: { page } };
}

export function pasearHref(island: IslandId, modo: 'dentro' | 'fuera') {
  return { pathname: '/pasear' as const, params: pasearParams(island, modo) };
}

let visit = 0;
export function pasearParams(island: IslandId, modo: 'dentro' | 'fuera') {
  return { island, modo, visit: String(++visit) };
}

export function activityHref(id: string, origen?: ActivityOrigin, execution?: string) {
  return { pathname: '/actividad/[id]' as const, params: { id, ...(origen ? { origen } : {}), ...(execution ? { execution } : {}) } };
}

export function originFromPath(path: string, page?: NotebookPage): ActivityOrigin | undefined {
  if (path === '/hoy') return 'hoy';
  if (path === '/pasear') return 'pasear';
  if (path === '/cuaderno') return 'cuaderno';
  if (path === '/cuaderno/pagina' && page) return `cuaderno:${page}`;
  const island = islandId(path.startsWith('/isla/') ? path.slice(6) : null);
  return island ? `isla:${island}` : undefined;
}

export function activityReturn(origen: unknown, plan: boolean) {
  if (origen === 'cuaderno' || origen === 'pasear' || origen === 'hoy') return `/${origen}` as const;
  if (typeof origen === 'string') {
    const [kind, value, ...rest] = origen.split(':');
    if (!rest.length) {
      const island = kind === 'isla' && islandId(value);
      if (island) return islaHref(island);
      const page = kind === 'cuaderno' && notebookPage(value);
      if (page) return cuadernoHref(page);
    }
  }
  return plan ? cuadernoHref('today') : '/hoy';
}

/** Enlaces emitidos por la API actual y por versiones anteriores del cliente. */
export function avisoHref(url: string) {
  if (!url.startsWith('/') || url.startsWith('//')) return null;
  const [path, search] = url.split('?');
  if (path === '/mundo') return '/mundos';
  if (path === '/avance') return '/premios';
  if (path === '/yo' || path === '/cuaderno') {
    const params = new URLSearchParams(search);
    if (path === '/cuaderno' || params.get('section') === 'cuaderno') {
      const page = notebookPage(params.get('page'));
      return page ? cuadernoHref(page) : '/cuaderno';
    }
    if (params.get('section') === 'personaje') return '/ropa';
    const spot = params.get('spot');
    if (spot === 'voz' || spot === 'ritmo' || spot === 'hey') return { pathname: '/voz' as const, params: { spot } };
    if (spot === 'datos' || spot === 'ayuda' || spot === 'salir') return { pathname: '/cuenta' as const, params: { spot } };
    return '/yo';
  }
  const id = ACTIVITY_IDS.find((value) => path === `/actividad/${value}`);
  if (id) return activityHref(id, 'hoy');
  if (path === '/hoy' || path === '/mundos' || path === '/premios') return path;
  return null;
}
