import type { LetterLessonId } from '@mundoazul/shared';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { progresoLetras } from '../src/features/actividades/letras/progreso';
import { useEscribir } from '../src/features/actividades/letras/use-escribir';
import { useMiNombre } from '../src/features/actividades/letras/use-mi-nombre';
import type { ActivityProps } from '../src/features/actividades/types';
import { matchCommand, type VoiceCommand } from '../src/lib/voice/commands';
import { probarHook } from './letters-hook-harness';

const speak = vi.fn().mockResolvedValue(true);
const stop = vi.fn();
let hechas: LetterLessonId[] = [];
let commands: VoiceCommand[] = [];
let nickname: string | null = null;
let focused = true;

vi.mock('expo-router', () => ({ useIsFocused: () => focused }));
vi.mock('../src/api/queries', () => ({ useMe: () => ({ data: { profile: { nickname } }, isPending: false }) }));
vi.mock('../src/lib/voice', () => ({ useVoice: () => ({ speak, stop }), useVoiceCommands: (value: VoiceCommand[]) => { commands = value; } }));
vi.mock('../src/features/actividades/letras/use-progreso', () => ({
  useProgresoLetras: () => ({ ...progresoLetras(hechas), cargando: false }),
}));

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
  nickname = null;
  focused = true;
  hechas = [];
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

async function montar<T>(hook: (props: Pick<ActivityProps, 'onComplete'>) => T) {
  const onComplete = vi.fn();
  const mounted = await probarHook(() => hook({ onComplete }));
  cleanup = mounted.desmontar;
  return { ...mounted, onComplete };
}

function trazar(trazo: ReturnType<typeof useEscribir>['trazo']) {
  for (const { puntos } of trazo.guia) {
    const [inicio, ...resto] = puntos;
    trazo.empezar(inicio!.x, inicio!.y);
    resto.forEach(({ x, y }) => trazo.mover(x, y));
    trazo.soltar();
  }
}

it('repasar el asta de la b cuenta como fallo y dice cuál trazo falta', async () => {
  nickname = 'Abe';
  const { actual } = await montar(useMiNombre);
  await act(() => trazar(actual().trazo));
  expect(actual().caracteres[actual().indiceCaracter!]?.texto).toBe('b');
  const repasarAsta = () => act(() => {
    const trazo = actual().trazo;
    const [inicio, ...resto] = trazo.guia[0]!.puntos;
    trazo.empezar(inicio!.x, inicio!.y);
    resto.forEach(({ x, y }) => trazo.mover(x, y));
    trazo.soltar();
  });
  speak.mockClear();
  for (let n = 0; n < 3; n++) await repasarAsta();
  expect(actual().trazo.intentos).toBe(0);
  expect(speak).not.toHaveBeenCalled();
  await repasarAsta();
  expect(actual().trazo).toMatchObject({ intentos: 1, tinta: [] });
  expect(speak).toHaveBeenLastCalledWith('Te falta el trazo 2.', expect.anything());
  for (let n = 0; n < 4; n++) await repasarAsta();
  expect(actual().trazo.demostrar).toBe(true);
  expect(speak.mock.calls.slice(-2).map(([texto]) => texto)).toEqual([
    'Te falta el trazo 2.', 'Casi. Mira cómo se hace y prueba otra vez.',
  ]);
  for (let n = 0; n < 4; n++) await repasarAsta();
  expect(actual().caracteres[actual().indiceCaracter!]?.texto).toBe('e');
  expect(actual().trazo.primerIntento).toBe(1);
});

it.each([
  ['Escribir', useEscribir, 'Eso es.'],
  ['Mi nombre', useMiNombre, 'Prueba otra vez. Empieza en el punto.'],
] as const)('%s consume su mensaje de evaluación una sola vez aunque cambie el foco', async (_nombre, hook, mensaje) => {
  nickname = 'Ana';
  const { actual, renderizar } = await montar((props) => hook(props).trazo);
  await act(() => {
    if (mensaje === 'Eso es.') trazar(actual());
    else { actual().empezar(8, 8); actual().soltar(); }
  });
  expect(speak.mock.calls.filter(([texto]) => texto === mensaje)).toHaveLength(1);
  focused = false;
  await renderizar();
  focused = true;
  await renderizar();
  expect(speak.mock.calls.filter(([texto]) => texto === mensaje)).toHaveLength(1);
});

it('escritura empieza con tres vocales si todavía no hay lecciones', async () => {
  const { actual } = await montar(useEscribir);
  expect(actual().tareas.map(({ texto }) => texto)).toEqual(['a', 'e', 'i']);
});

it('escritura asigna minúscula, mayúscula, repaso y una palabra corta de la última lección', async () => {
  hechas = ['vocales-1', 'vocales-2', 'p', 'm'];
  const { actual } = await montar(useEscribir);
  expect(actual().tareas.map(({ tipo, texto }) => [tipo, texto])).toEqual([
    ['letra', 'm'], ['letra', 'M'], ['repaso', 'p'], ['palabra', 'mamá'],
  ]);
});

it('escritura entrega el puntaje y solo la cantidad de letras trazadas', async () => {
  const { actual, onComplete } = await montar(useEscribir);
  for (let n = 0; n < 3; n++) await act(() => trazar(actual().trazo));
  expect(onComplete.mock.calls).toEqual([[{ score: 100, data: { letras: 3 } }]]);
});

it('borrar por voz limpia la tinta de la actividad activa', async () => {
  const { actual } = await montar(useEscribir);
  await act(() => actual().trazo.empezar(0, 1));
  await act(() => matchCommand(['borrar'], commands)?.run());
  expect(actual().trazo.tinta).toEqual([]);
});

it('sin apodo pide un nombre y explica cómo corregir letras sin glifo', async () => {
  const { actual } = await montar(useMiNombre);
  expect(actual().paso).toBe('pide-nombre');
  await act(() => actual().ponerNombre('Åna'));
  expect(actual().errorNombre).toContain('alfabeto español');
  expect(actual().paso).toBe('pide-nombre');
  await act(() => actual().ponerNombre('jOSÉ'));
  expect(actual().caracteres.map(({ texto }) => texto).join('')).toBe('José');
});

it('del apodo usa la primera palabra y muestra el signo intermedio sin trazarlo', async () => {
  nickname = '«a-Ña MARÍA';
  const { actual } = await montar(useMiNombre);
  expect(actual().caracteres.map(({ texto }) => texto).join('')).toBe('«A-ña');
  expect(actual().caracteres[2]?.glifo).toBeNull();
  expect(actual().indiceCaracter).toBe(1);
  await act(() => trazar(actual().trazo));
  expect(actual().indiceCaracter).toBe(3);
});

it.each([
  ['Don Lucho', 'Lucho'], [' DoÑa  roSa ', 'Rosa'], ['Sr. Andrés', 'Andrés'],
  ['SRA. Eva', 'Eva'], ['Señor Luis', 'Luis'], ['Señora Ana', 'Ana'],
  ['Abuelo Paco', 'Paco'], ['Abuela Luz', 'Luz'], ['Tío Raúl', 'Raúl'], ['Tía María José', 'María'],
  ['Sr. Don Lucho', 'Lucho'], ['Doña', 'Doña'],
])('toma la primera palabra del nombre para el apodo %s', async (apodo, esperado) => {
  nickname = apodo;
  const { actual } = await montar(useMiNombre);
  expect(actual().caracteres.map(({ texto }) => texto).join('')).toBe(esperado);
});

it('firma libre conserva la tinta en memoria y entrega únicamente un número', async () => {
  const { actual, onComplete } = await montar(useMiNombre);
  await act(() => actual().ponerNombre('Ana'));
  for (let n = 0; n < 3; n++) await act(() => trazar(actual().trazo));
  expect(actual().paso).toBe('firma');
  await act(() => { const { firma } = actual(); firma.empezar(9, 9); firma.mover(10, 10); firma.soltar(); });
  expect(actual().firma.tinta).toEqual([[{ x: 9, y: 9 }, { x: 10, y: 10 }]]);
  await act(() => actual().listo());
  expect(onComplete.mock.calls).toEqual([[{ score: 100, data: { letras: 3 } }]]);
});
