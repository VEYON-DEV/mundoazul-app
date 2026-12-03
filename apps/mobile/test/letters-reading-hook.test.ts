import { activityById } from '@mundoazul/shared';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useLectura } from '../src/features/actividades/letras/use-lectura';
import { dibujoTocado, LETRAS_DICE, tocaste } from '../src/features/actividades/letras/voz-textos';
import { probarHook } from './letters-hook-harness';

const speak = vi.fn<(texto: string, options: unknown) => Promise<boolean>>();
const stop = vi.fn();
vi.mock('expo-router', () => ({ useIsFocused: () => true }));
vi.mock('../src/lib/voice', () => ({ useVoice: () => ({ speak, stop }), useVoiceCommands: vi.fn() }));
vi.mock('../src/features/actividades/letras/use-progreso', () => ({ useProgresoLetras: () => ({ hechas: [], cargando: false }) }));

let desmontar: (() => Promise<void>) | undefined;
afterEach(async () => {
  vi.useRealTimers();
  await desmontar?.();
  desmontar = undefined;
  vi.unstubAllGlobals();
  speak.mockReset();
});

it.each(['lee-y-elige', 'completa-palabra'] as const)('%s reintenta, lee el acierto antes de avanzar y guarda una vez', async (modo) => {
  const activity = activityById(modo)!;
  const say = vi.fn().mockResolvedValue(true);
  const onComplete = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  speak.mockResolvedValue(true);
  const hook = await probarHook(() => useLectura(modo, { activity, say, onComplete, onExit: vi.fn() }));
  ({ desmontar } = hook);
  const { actual } = hook;
  const elegir = (id: string) => act(async () => { actual().elegir(id); });
  vi.useFakeTimers();

  const primera = actual().ronda!;
  const mala = primera.opciones.find(({ id }) => id !== primera.correcta)!;
  await elegir(mala.id);
  const completo = modo === 'completa-palabra';
  expect(speak.mock.calls.slice(-2).map(([texto]) => texto)).toEqual([
    completo ? tocaste(mala.texto) : dibujoTocado(mala.texto),
    completo ? LETRAS_DICE.letraQueFalta : LETRAS_DICE.eligeDibujo,
  ]);
  await elegir(mala.id);
  expect(actual().estadoFicha(primera.correcta)).toBe('senalada');

  const voz = Promise.withResolvers<boolean>();
  speak.mockImplementationOnce(() => voz.promise);
  await elegir(primera.correcta);
  expect(speak).toHaveBeenLastCalledWith(primera.palabra, expect.anything());
  expect(actual().estadoFicha(primera.correcta)).toBe('iluminada');
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(actual().ronda).toBe(primera);
  await act(async () => { voz.resolve(true); });
  expect(actual().hechas).toBe(1);

  speak.mockResolvedValue(false);
  for (let indice = 1; indice < 5; indice += 1) {
    await elegir(actual().ronda!.correcta);
    await act(() => vi.advanceTimersByTimeAsync(500));
  }
  const resultado = { score: 80, data: { aciertos: 4, rondas: 5 } };
  expect(onComplete.mock.calls).toEqual([[resultado]]);
  expect(actual().errorGuardado).toBe(true);
  await act(async () => { actual().guardar(); actual().guardar(); });
  expect(onComplete.mock.calls).toEqual([[resultado], [resultado]]);
  expect(actual().errorGuardado).toBe(false);
});
