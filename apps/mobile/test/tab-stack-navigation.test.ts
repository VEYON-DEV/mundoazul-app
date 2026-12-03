import type { RouteNode } from 'expo-router/build/Route';
import { getNavigateAction } from 'expo-router/build/global-state/getNavigationAction';
import type { RouterRegistryEntry } from 'expo-router/build/global-state/routerRegistry';
import { StackRouter } from 'expo-router/build/react-navigation/routers/StackRouter';
import { TabRouter } from 'expo-router/build/react-navigation/routers/TabRouter';
import { describe, expect, it } from 'vitest';
import { abrirDestino, irAPestana, TAB_NAMES } from '../src/features/navegacion/destinos';

const appScreens = ['isla/[id]', 'pasear', 'cuaderno/pagina', 'tienda', 'premios', 'cuenta', 'voz', 'ropa'];
const stack = StackRouter({});
const tabs = TabRouter({ backBehavior: 'history' });
type NavigationState = Parameters<RouterRegistryEntry['reduce']>[0];

function node(route: string, children: RouteNode[] = []): RouteNode {
  return { route, children, type: children.length ? 'layout' : 'route', contextKey: route, dynamic: null, loadRoute: () => ({}) };
}

const routeNode = node('', [
  node('(app)', [node('(tabs)', TAB_NAMES.map((tab) => node(tab))), ...appScreens.map((screen) => node(screen))]),
  node('actividad/[id]'),
]);

const navigationReducer: RouterRegistryEntry = {
  reduce(state, action) {
    const { payload } = action;
    if (action.type !== 'NAVIGATE' || !payload || !('name' in payload) || typeof payload.name !== 'string') {
      throw new Error('This fixture only resolves navigation by href');
    }
    const navigate = { ...action, type: 'NAVIGATE' as const, payload: { ...payload, name: payload.name } };
    const options = { routeNames: state.routeNames, routeParamList: {}, routeGetIdList: { pasear: () => 'pasear' } };
    if (state.type === 'tab') {
      return tabs.getStateForAction(state as Parameters<typeof tabs.getStateForAction>[0], navigate, options);
    }
    return stack.getStateForAction(state as Parameters<typeof stack.getStateForAction>[0], navigate, options);
  },
};

function fixture(screens: string[], activity: boolean) {
  const route = (name: string, chain: string, state?: NavigationState) => ({ name, key: `${name}:${chain}`, state });
  const tabState: NavigationState = {
    stale: false, type: 'tab', key: 'navigator:0-0-0', routeKeySeq: TAB_NAMES.length,
    routeNames: [...TAB_NAMES], index: 0, routes: TAB_NAMES.map((tab, i) => route(tab, `0-0-0-${i}`)),
    history: [{ type: 'route', key: 'hoy:0-0-0-0' }],
  };
  const appState: NavigationState = {
    stale: false, type: 'stack', key: 'navigator:0-0', routeKeySeq: screens.length + 1,
    routeNames: ['(tabs)', ...appScreens], index: screens.length,
    routes: [route('(tabs)', '0-0-0', tabState), ...screens.map((name, i) => route(name, `0-0-${i + 1}`))],
  };
  const root: NavigationState = {
    stale: false, type: 'stack', key: 'navigator:0', routeKeySeq: activity ? 2 : 1,
    routeNames: ['(app)', 'actividad/[id]'], index: activity ? 1 : 0,
    routes: [route('(app)', '0-0', appState), ...(activity ? [route('actividad/[id]', '0-1')] : [])],
  };
  const container: NavigationState = {
    stale: false, type: 'stack', key: 'navigator:root', routeKeySeq: 1,
    routeNames: ['__root'], index: 0, routes: [route('__root', '0', root)],
  };
  const states = [container, root, appState, tabState];
  const registry = new Map(states.map((state) => [state.key, navigationReducer]));
  type Navigation = Parameters<typeof irAPestana>[0];
  const router: Navigation = {
    navigate(href, options) {
      const name = typeof href === 'string' ? href.slice(1) : href.pathname.slice(1);
      const params = typeof href === 'object' ? href.params : undefined;
      const appDestination = TAB_NAMES.some((tab) => tab === name)
        ? { name: '(tabs)', state: { routes: [{ name }] } }
        : { name, params };
      const result = getNavigateAction(String(href), options ?? {}, {
        routeNode, registry,
        linking: { config: { screens: {} }, getStateFromPath: () => ({
          routes: [{ name: '__root', state: { routes: [{ name: '(app)', state: { routes: [appDestination] } }] } }],
        }) },
      }, 'NAVIGATE', undefined, undefined, undefined, container);
      if (result.status !== 'action') throw new Error('Expo Router could not resolve the destination');

      const { action } = result;
      const target = states.find((state) => state.key === action.target)!;
      const reduced = registry.get(target.key)!.reduce(target, action);
      if (!reduced || typeof reduced !== 'object') throw new Error('Expo Router did not handle the action');
      Object.assign(target, reduced.state);
    },
  };
  return { router, root };
}

describe('navegación con los reductores de Expo Router 58', () => {
  const origins = [
    { name: '(tabs)', screens: [], activity: false },
    ...appScreens.map((screen) => ({ name: screen, screens: [screen], activity: false })),
    { name: 'Isla bajo Pasear', screens: ['isla/[id]', 'pasear'], activity: false },
    { name: 'Actividad sobre Pasear', screens: ['isla/[id]', 'pasear'], activity: true },
  ];

  it.each(origins)('selecciona cada pestaña desde $name y conserva el mismo (tabs)', ({ screens, activity }) => {
    for (const tab of TAB_NAMES) {
      const { router, root } = fixture(screens, activity);
      irAPestana(router, `/${tab}`);
      expect(root.routes.map((r) => r.name)).toEqual(['(app)']);
      const app = root.routes[0]!.state!;
      expect(app.routes.map(({ key }) => key)).toEqual(['(tabs):0-0-0']);
      const tabs = app.routes[0]!.state!;
      expect(tabs.routes[tabs.index!]?.name).toBe(tab);
    }
  });

  it.each([
    { top: 'premios', beneath: 'tienda' },
    { top: 'tienda', beneath: 'premios' },
  ] as const)('desde $top vuelve a $beneath y conserva su clave', ({ beneath, top }) => {
    const { router, root } = fixture([beneath, top], false);
    abrirDestino(router, `/${beneath}`);
    expect(root.routes[0]!.state!.routes.map((route) => route.key)).toEqual(['(tabs):0-0-0', `${beneath}:0-0-1`]);
  });

  it('reutiliza Pasear al abrir otra isla desde Tienda', () => {
    const { router, root } = fixture(['isla/[id]', 'pasear', 'tienda'], false);
    router.navigate({ pathname: '/pasear', params: { island: 'tiempo', modo: 'dentro' } });
    const stack = root.routes[0]!.state!;
    const pasear = stack.routes.filter(({ name }) => name === 'pasear');
    expect(pasear).toEqual([expect.objectContaining({ key: 'pasear:0-0-2', params: { island: 'tiempo', modo: 'dentro' } })]);
    expect(stack.routes[stack.index!]?.name).toBe('pasear');
  });
});
