import type { AssistantTarget } from '@mundoazul/shared';
import { router } from 'expo-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redirectSystemPath } from '../app/+native-intent';
import { matchCommand } from '../src/lib/voice/commands';
import { navigationCommands } from '../src/lib/voice/navigation';
import { navigateAssistantTarget, openAssistantCamera } from '../src/lib/voice/navigation-runtime';
import { accountEntryCommands } from '../src/lib/voice/account-commands';
import { activityReturn, avisoHref, originFromPath } from '../src/features/navegacion/destinos';
import { assistantDestination, assistantScreen } from '../src/lib/voice/navigation-destinations';
import { openAccountRoom } from '../src/lib/voice/account-runtime';

vi.mock('expo-router', () => ({ router: { navigate: vi.fn(), push: vi.fn(), setParams: vi.fn() } }));
beforeEach(() => vi.clearAllMocks());

function spokenTarget(phrase: string): AssistantTarget | undefined {
  let result: AssistantTarget | undefined;
  const command = matchCommand([phrase], navigationCommands((target) => { result = target; }));
  command?.run();
  return result;
}

describe('destinos de voz desde cualquier pantalla', () => {
  it.each(['mira esto', 'te quiero mostrar algo', 'abre la cámara'])('abre la cámara localmente con «%s»', phrase => {
    const go = vi.fn();
    const command = matchCommand([phrase], navigationCommands(go, '/hoy', openAssistantCamera));
    expect(command?.label).toBe('Abrir la cámara');
    command?.run();
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith('/camara');
    expect(go).not.toHaveBeenCalled();
    expect(matchCommand([phrase], navigationCommands(go, '/hoy'))?.label).not.toBe('Abrir la cámara');
    expect(matchCommand([phrase], navigationCommands(go, '/camara', openAssistantCamera))?.label).not.toBe('Abrir la cámara');
  });

  it.each(['mi casa', 'quiero ir a mi casa', 'volver a mi casa'])(
    '%s abre el menú de casa y conserva la ciudad como destino distinto', (phrase) => {
      expect(spokenTarget(phrase)).toEqual({ kind: 'screen', screen: 'yo' });
      expect(spokenTarget('mi ciudad')).toEqual({ kind: 'island', islandId: 'ciudad' });
    },
  );

  it('reconoce los nombres visibles de mundos y logros', () => {
    expect(spokenTarget('mis mundos')).toEqual({ kind: 'screen', screen: 'mundo' });
    expect(spokenTarget('mis logros')).toEqual({ kind: 'screen', screen: 'avance' });
  });

  it.each([
    ['quiero aprender a leer', 'letras'],
    ['quiero escribir', 'escribir'],
    ['mi firma', 'mi-nombre'],
    ['quiero jugar a lee y elige', 'lee-y-elige'],
    ['completar palabras', 'completa-palabra'],
  ] as const)('abre %s en su actividad del Reino de las Letras', (phrase, activityId) => {
    const target = { kind: 'activity', activityId } as const;
    expect(spokenTarget(phrase)).toEqual(target);
    expect(assistantDestination(target)).toEqual({ kind: 'activity', id: activityId });
    expect(avisoHref(`/actividad/${activityId}`)).toEqual({ pathname: '/actividad/[id]', params: { id: activityId, origen: 'hoy' } });
  });

  it('abre el Reino de las Letras por nombre', () => {
    const target = { kind: 'island', islandId: 'conocimiento' } as const;
    expect(spokenTarget('llévame al Reino de las Letras')).toEqual(target);
    expect(assistantDestination(target)).toEqual({ kind: 'island', id: 'conocimiento',
      href: { pathname: '/isla/[id]', params: { id: 'conocimiento' } } });
  });

  it('no abre una actividad de letras al pedir escribir un mensaje', () => {
    const target = spokenTarget('quiero escribir un mensaje');
    expect(target?.kind === 'activity' ? target.activityId : undefined).not.toBe('escribir');
  });

  it('abre Yo y conserva premios y mundos en el contrato del agente', () => {
    navigateAssistantTarget({ kind: 'screen', screen: 'yo' });
    expect(router.navigate).toHaveBeenLastCalledWith('/yo', { __internal__popToNavigator: true });
    expect(assistantDestination({ kind: 'screen', screen: 'avance' })).toEqual({ kind: 'route', href: '/premios' });
    expect(assistantDestination({ kind: 'screen', screen: 'mundo' })).toEqual({ kind: 'route', href: '/mundos' });
  });

  it('una página del cuaderno se apila sin exponer el alias de foco en la URL', () => {
    navigateAssistantTarget({ kind: 'notebook', page: 'goals', focusAlias: 'objetivo-1', step: 2 });
    expect(router.navigate).toHaveBeenLastCalledWith({ pathname: '/cuaderno/pagina', params: { page: 'goals' } });
    expect(assistantScreen('/cuaderno/pagina', 'goals', null)).toBe('/cuaderno/pagina?page=goals');
  });

  it('una isla abre su ficha fuera de Pasear y mueve la cámara dentro de Pasear', () => {
    expect(spokenTarget('ve a la isla de mente')).toEqual({ kind: 'island', islandId: 'mente' });
    navigateAssistantTarget({ kind: 'island', islandId: 'mente' }, '/mundos');
    expect(router.navigate).toHaveBeenLastCalledWith({ pathname: '/isla/[id]', params: { id: 'mente' } });
    vi.mocked(router.navigate).mockClear();
    navigateAssistantTarget({ kind: 'island', islandId: 'mente' }, '/pasear?isla=ciudad');
    navigateAssistantTarget({ kind: 'island', islandId: 'mente' }, '/pasear?isla=mente');
    expect(router.navigate).not.toHaveBeenCalled();
    expect(router.setParams).toHaveBeenNthCalledWith(1, { island: 'mente', modo: 'dentro', visit: expect.any(String) });
    expect(vi.mocked(router.setParams).mock.calls[0]?.[0].visit).not.toBe(vi.mocked(router.setParams).mock.calls[1]?.[0].visit);
    expect(() => navigateAssistantTarget({ kind: 'island', islandId: 'vinculos' }, '/pasear')).toThrow(/todavía/);
    expect(router.setParams).toHaveBeenCalledTimes(2);
    expect(assistantScreen('/pasear', null, 'mente')).toBe('/pasear?isla=mente');
  });

  it('recuerda de qué isla o página se abrió una actividad', () => {
    navigateAssistantTarget({ kind: 'activity', activityId: 'parejas' }, '/isla/mente');
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/actividad/[id]', params: { id: 'parejas', origen: 'isla:mente' } });
    const origin = originFromPath('/cuaderno/pagina', 'goals');
    expect(activityReturn(origin, true)).toEqual({ pathname: '/cuaderno/pagina', params: { page: 'goals' } });
    expect(originFromPath('/hoy')).toBe('hoy');
    expect(activityReturn('hoy', true)).toBe('/hoy');
    expect(activityReturn('isla:https://otro-destino', false)).toBe('/hoy');
  });

  it.each(['mi avatar', 'mi personaje', 'mi mini yo', 'personalizar mi personaje', 'armario', 'abrir el armario'])(
    '%s abre el probador directamente sin una petición al modelo', (phrase) => {
      vi.mocked(router.navigate).mockClear();
      matchCommand([phrase], accountEntryCommands(openAccountRoom))?.run();
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith('/ropa');
    },
  );

  it('mi cuaderno abre la pestaña y mi ficha su página', () => {
    matchCommand(['mi cuaderno'], accountEntryCommands(openAccountRoom))?.run();
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith('/cuaderno', { __internal__popToNavigator: true });
    expect(spokenTarget('mi ficha')).toEqual({ kind: 'notebook', page: 'facts' });
  });

  it.each(['/hoy', '/mundos', '/isla/mente', '/pasear', '/cuaderno', '/yo', '/tienda', '/premios', '/cuenta', '/voz', '/ropa'])(
    'envía al agente la ruta real %s', (path) => expect(assistantScreen(path, null, null)).toBe(path),
  );

  it('encender Acompañarme no navega: lo atiende la sesión al terminar la respuesta', () => {
    vi.mocked(router.navigate).mockClear(); vi.mocked(router.push).mockClear();
    navigateAssistantTarget({ kind: 'companion', goal: 'YouTube: buscar recetas' });
    expect(router.navigate).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('el modelo no puede convertir un destino en una ruta arbitraria', () => {
    vi.mocked(router.navigate).mockClear();
    expect(() => navigateAssistantTarget({ kind: 'screen', screen: 'https://example.invalid' } as unknown as AssistantTarget)).toThrow();
    expect(router.navigate).not.toHaveBeenCalled();
  });
});

describe('avisos y ajustes', () => {
  it('migra enlaces emitidos por el servidor a pantallas conocidas', () => {
    expect(avisoHref('/yo?section=cuaderno&page=notes')).toEqual({ pathname: '/cuaderno/pagina', params: { page: 'notes' } });
    expect(avisoHref('/avance')).toBe('/premios');
    expect(avisoHref('/mundo')).toBe('/mundos');
    expect(avisoHref('/actividad/medicinas')).toEqual({ pathname: '/actividad/[id]', params: { id: 'medicinas', origen: 'hoy' } });
    expect(avisoHref('https://example.invalid')).toBeNull();
    expect(avisoHref('/actividad/desconocida')).toBeNull();
  });

  it.each([
    ['mundoazul:///mundo', '/mundos'],
    ['mundoazul:///yo?section=cuaderno&page=goals', '/cuaderno/pagina?page=goals'],
    ['https://mundoazul.example/yo?section=cuaderno&page=goals', '/cuaderno/pagina?page=goals'],
    ['mundoazul:///hoy', 'mundoazul:///hoy'],
  ])('redirige %s al destino compatible', (path, expected) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(expected);
    expect(redirectSystemPath({ path, initial: false })).toBe(expected);
  });

  it('conserva el tratamiento de sesión de Google', () => {
    const path = 'mundoazul:///?cookie=value';
    expect(redirectSystemPath({ path, initial: true })).toBe('/');
    expect(redirectSystemPath({ path, initial: false })).toBeNull();
  });

  it.each([
    ['mi cuenta', { pathname: '/cuenta', params: { spot: 'datos', visit: expect.any(String) } }],
    ['mi voz', { pathname: '/voz', params: { spot: 'voz', visit: expect.any(String) } }],
  ])('abre %s por voz', (phrase, expected) => {
    matchCommand([phrase], accountEntryCommands(openAccountRoom))?.run();
    expect(router.navigate).toHaveBeenLastCalledWith(expected);
  });
});

describe('voz para Tienda y Premios', () => {
  const commands = (route: string) => [
    ...accountEntryCommands(openAccountRoom, route),
    ...navigationCommands((target) => navigateAssistantTarget(target, route), route),
  ];
  it.each([
    ['ir a la tienda', '/tienda'],
    ['abrir la tienda', '/tienda'],
    ['la tienda', '/tienda'],
    ['mis premios', '/premios'],
  ])('abre %s fuera de una actividad y la deja a la actividad dentro', (phrase, href) => {
    matchCommand([phrase], commands('/hoy'))?.run();
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(href, { __internal__popToNavigator: true });
    expect(matchCommand([phrase], commands('/actividad/lista-compras'))).toBeNull();
  });
  it.each(['comprar pan', 'quiero comprar leche', 'qué hay en la tienda', 'comprar', 'tienda'])(
    'mantiene la frase «%s» para la conversación o el dictado', (phrase) => {
      expect(matchCommand([phrase], commands('/hoy'))).toBeNull();
      expect(matchCommand([phrase], commands('/actividad/lista-compras'))).toBeNull();
    },
  );
});
