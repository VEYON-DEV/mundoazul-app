import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useProgress } from '../src/api/game';
import { useProgresoLetras } from '../src/features/actividades/letras/use-progreso';
import { probarHook } from './letters-hook-harness';

const cache = new Map<string, string>();
const api = vi.fn();
const cacheA = 'mundoazul.letras.61';
let userId = 'a';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-secure-store', () => ({
  getItem: (key: string) => cache.get(key) ?? null,
  setItem: (key: string, value: string) => { cache.set(key, value); },
}));
vi.mock('../src/api/queries', () => ({ useSession: () => ({ data: { user: { id: userId }, session: { id: 'session' } } }) }));
vi.mock('../src/api/http', () => ({ api: (...args: unknown[]) => api(...args) }));

let cleanup: (() => Promise<void>) | undefined;
async function montar<T>(usarHook: () => T) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const hook = await probarHook(usarHook, (child) => createElement(QueryClientProvider, { client }, child));
  cleanup = async () => { await hook.desmontar(); client.clear(); };
  return hook;
}

afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
  onlineManager.setOnline(true);
  cache.clear();
  userId = 'a';
  api.mockReset();
  vi.unstubAllGlobals();
});

it('sin conexión usa los ids válidos de la caché en orden curricular', async () => {
  onlineManager.setOnline(false);
  cache.set(cacheA, JSON.stringify(['p', 'vocales-1', 'vieja', 'p']));
  const { actual } = await montar(useProgresoLetras);
  expect(actual()).toMatchObject({ hechas: ['vocales-1', 'p'], proxima: 'vocales-2', cargando: false });
  expect(actual()).not.toHaveProperty('grafemas');
  expect(api).not.toHaveBeenCalled();
});

it('sin conexión otra cuenta no recibe las lecciones de la primera', async () => {
  onlineManager.setOnline(false);
  cache.set(cacheA, JSON.stringify(['vocales-1']));
  userId = 'b';
  const { actual } = await montar(useProgresoLetras);
  expect(actual()).toMatchObject({ hechas: [], proxima: 'vocales-1', cargando: false });
});

it('un guardado confirmado agrega la lección a la caché local', async () => {
  onlineManager.setOnline(false);
  cache.set(cacheA, JSON.stringify(['p']));
  const { actual } = await montar(useProgresoLetras);
  await act(() => actual().confirmarLeccion('vocales-1'));
  expect(JSON.parse(cache.get(cacheA)!)).toEqual(['vocales-1', 'p']);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(actual().hechas).toEqual(['vocales-1', 'p']);
  });
});

it('usa el progreso remoto cuando la API devuelve lessons', async () => {
  cache.set(cacheA, JSON.stringify(['p']));
  api.mockResolvedValue({ lessons: ['vocales-1', 'vocales-2'] });
  const { actual } = await montar(useProgresoLetras);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(actual().hechas).toEqual(['vocales-1', 'vocales-2']);
  });
  expect(cache.get(cacheA)).toBe('["vocales-1","vocales-2"]');
});

it('el progreso general y Letras comparten una sola petición y caché por sesión', async () => {
  api.mockResolvedValueOnce({ credits: 20, lessons: ['p'] });
  const { actual, renderizar } = await montar(() => ({ general: useProgress(), letras: useProgresoLetras() }));
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(actual().general.data?.credits).toBe(20);
  });
  expect(api).toHaveBeenCalledTimes(1);
  expect(actual().letras.hechas).toEqual(['p']);
  await act(() => actual().letras.confirmarLeccion('vocales-1'));
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(actual().general.data?.lessons).toEqual(['vocales-1', 'p']);
  });

  onlineManager.setOnline(false);
  userId = 'b';
  await renderizar();
  expect(actual().general.data).toBeUndefined();
  expect(actual().letras.hechas).toEqual([]);
});
