import { LETTER_LESSONS, type LetterLessonId } from '@mundoazul/shared';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { ejerciciosDe } from '../src/features/actividades/letras/leccion-modelo';
import { progresoLetras } from '../src/features/actividades/letras/progreso';
import { useLeccion } from '../src/features/actividades/letras/use-leccion';
import { arma, encuentra, GLOBO_LETRAS } from '../src/features/actividades/letras/voz-textos';
import { matchCommand, type VoiceCommand } from '../src/lib/voice/commands';
import { probarHook } from './letters-hook-harness';

const speak = vi.fn<(text: string) => Promise<boolean>>().mockResolvedValue(true);
const stop = vi.fn();
const confirmarLeccion = vi.fn();
let hechas: LetterLessonId[] = [];
let commands: VoiceCommand[] = [];

vi.mock('expo-router', () => ({ useIsFocused: () => true }));
vi.mock('../src/lib/voice', () => ({ useVoice: () => ({ speak, stop }), useVoiceCommands: (value: VoiceCommand[]) => { commands = value; } }));
vi.mock('../src/features/actividades/letras/use-progreso', () => ({
  useProgresoLetras: () => ({ ...progresoLetras(hechas), cargando: false, confirmarLeccion }),
}));

let cleanup: (() => PromiseLike<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
  hechas = [];
  speak.mockReset().mockResolvedValue(true);
  confirmarLeccion.mockClear();
  vi.unstubAllGlobals();
});

async function leccion(completadas: LetterLessonId[] = []) {
  hechas = completadas;
  const onComplete = vi.fn();
  const mostrar = vi.fn();
  let accionDelPersonaje: (() => void) | undefined;
  const registrarRepeticion = (accion: () => void) => {
    accionDelPersonaje = accion;
    return () => { accionDelPersonaje = undefined; };
  };
  const props = { onComplete, mostrar, registrarRepeticion };
  const hook = await probarHook(() => useLeccion(props));
  cleanup = hook.desmontar;
  const { actual } = hook;
  const seguir = () => act(() => actual().seguir());
  const rondaCorrecta = async () => {
    const current = actual();
    const ficha = current.fichas.find(({ texto }) => texto === current.ronda?.objetivo)!;
    await act(() => current.elegir(ficha.id));
  };
  const avanzarAEncontrar = async () => { await seguir(); await seguir(); };
  const hacerRondas = async () => { for (let n = 0; n < 3; n++) await rondaCorrecta(); };
  const tocarParteCorrecta = async () => {
    const current = actual();
    const parte = current.armado!.parts[current.loArmado.length];
    await act(() => current.tocarParte(current.fichas.find(({ texto }) => texto === parte)!.id));
  };
  const hacerArmados = async () => {
    while (actual().paso === 'arma') await tocarParteCorrecta();
  };
  const tocarPersonaje = () => act(() => accionDelPersonaje?.());
  return { actual, seguir, rondaCorrecta, avanzarAEncontrar, hacerRondas, hacerArmados, tocarParteCorrecta,
    onComplete, mostrar, tocarPersonaje, accionDelPersonaje: () => accionDelPersonaje };
}

it('el personaje repite la sílaba de Encuentra aunque el globo la oculte', async () => {
  const l = await leccion(['vocales-1', 'vocales-2']);
  await l.avanzarAEncontrar();
  expect(l.mostrar).toHaveBeenLastCalledWith(GLOBO_LETRAS.encuentra);
  speak.mockClear();
  await l.tocarPersonaje();
  expect(speak.mock.calls).toEqual([[encuentra(l.actual().ronda!.objetivo), { explicit: true }]]);
});

it('el personaje repite la indicación completa de Arma sin dibujo y limpia el registro al salir', async () => {
  const l = await leccion(['vocales-1', 'vocales-2']);
  await l.avanzarAEncontrar();
  await l.hacerRondas();
  while (l.actual().armado?.drawing) await l.tocarParteCorrecta();
  expect(l.mostrar).toHaveBeenLastCalledWith(GLOBO_LETRAS.armaOida);
  speak.mockClear();
  await l.tocarPersonaje();
  expect(speak.mock.calls).toEqual([[arma(l.actual().armado!.word), { explicit: true }]]);
  await act(() => l.actual().escucharOtraVez());
  expect(speak.mock.calls[1]).toEqual(speak.mock.calls[0]);

  await cleanup?.();
  cleanup = undefined;
  expect(l.accionDelPersonaje()).toBeUndefined();
});

it('abre la primera lección pendiente aunque se haya completado otra posterior', async () => {
  const { actual } = await leccion(['vocales-1', 'p']);
  expect(actual().leccion?.id).toBe('vocales-2');
});

it('solo deja elegir lecciones hechas y la siguiente', async () => {
  const { actual } = await leccion(['vocales-1', 'p']);
  await act(() => actual().elegirLeccion('m'));
  expect(actual().leccion?.id).toBe('vocales-2');
  await act(() => actual().elegirLeccion('p'));
  expect(actual().leccion?.id).toBe('p');
});

it('recorre conoce, escucha, encuentra, arma, lee y fin en una lección con todo el contenido', async () => {
  const l = await leccion(['vocales-1', 'vocales-2']);
  const pasos = [l.actual().paso];
  await l.seguir(); pasos.push(l.actual().paso);
  await l.seguir(); pasos.push(l.actual().paso);
  await l.hacerRondas(); pasos.push(l.actual().paso);
  await l.hacerArmados(); pasos.push(l.actual().paso);
  for (let n = 0; n < 3; n++) await l.seguir();
  pasos.push(l.actual().paso);
  expect(pasos).toEqual(['conoce', 'escucha', 'encuentra', 'arma', 'lee', 'fin']);
});

it('tras tres rondas de vocales salta los pasos sin contenido', async () => {
  const l = await leccion();
  await l.avanzarAEncontrar();
  await l.hacerRondas();
  expect(l.actual().paso).toBe('fin');
});

it.each(LETTER_LESSONS.map((lesson) => [lesson.id, lesson] as const))('%s tiene tres opciones por ronda', (_id, lesson) => {
  const { rondas } = ejerciciosDe(lesson, () => 0.5);
  expect(rondas.map(({ fichas }) => new Set(fichas.map(({ texto }) => texto)).size)).toEqual([3, 3, 3]);
});

it('arma conserva las sílabas repetidas como fichas separadas y suma un distractor', () => {
  const leccionP = LETTER_LESSONS.find(({ id }) => id === 'p')!;
  const { parts, fichas } = ejerciciosDe(leccionP).armados[0]!;
  expect(fichas.map(({ texto }) => texto).filter((texto) => parts.includes(texto))).toEqual(['pa', 'pa']);
  expect(new Set(fichas.map(({ id }) => id)).size).toBe(3);
});

it('cada palabra para armar tiene un distractor de la misma lección', () => {
  const sinDistractor = LETTER_LESSONS.flatMap((lesson) => ejerciciosDe(lesson).armados
    .filter(({ parts, fichas }) => fichas.filter(({ texto }) => !parts.includes(texto)).length !== 1)
    .map(({ word }) => `${lesson.id}: ${word}`));
  expect(sinDistractor).toEqual([]);
});

it('dice cuál ficha se tocó, señala la correcta y conserva la ronda al fallar', async () => {
  const l = await leccion();
  await l.avanzarAEncontrar();
  const ronda = l.actual().ronda!;
  const wrong = ronda.fichas.find(({ texto }) => texto !== ronda.objetivo)!;
  await act(() => l.actual().elegir(wrong.id));
  expect(l.actual().ronda).toBe(ronda);
  expect(l.actual().error).toMatchObject({ ficha: wrong, correcta: { texto: ronda.objetivo } });
  expect(speak.mock.calls.slice(-2).map(([text]) => text)).toEqual([`Esa dice «${wrong.texto}».`, `«${ronda.objetivo}» es esta.`]);
});

it('puntúa aciertos al primer intento y entrega el id de lección una vez', async () => {
  const l = await leccion();
  await l.avanzarAEncontrar();
  const wrong = l.actual().fichas.find(({ texto }) => texto !== l.actual().ronda?.objetivo)!;
  await act(() => l.actual().elegir(wrong.id));
  await act(() => l.actual().elegir(wrong.id));
  await l.hacerRondas();
  await l.seguir();
  expect(l.onComplete.mock.calls).toEqual([[{ score: 67, data: { leccion: 'vocales-1' } }]]);
  expect(confirmarLeccion).toHaveBeenCalledWith('vocales-1');
});

it('espera la voz antes de iluminar la palabra siguiente', async () => {
  const l = await leccion(['vocales-1', 'vocales-2', 'p']);
  await l.avanzarAEncontrar();
  await l.hacerRondas();
  let finish!: (value: boolean) => void;
  speak.mockImplementation((text) => text === 'Mi' ? new Promise((resolve) => { finish = resolve; }) : Promise.resolve(true));
  await l.hacerArmados();
  expect(l.actual().iluminada).toEqual({ tipo: 'palabra', indice: 0 });
  expect(l.actual().hablando).toBe(true);
  expect(speak).not.toHaveBeenCalledWith('mamá.', expect.anything());
  await act(() => finish(true));
  expect(speak).toHaveBeenCalledWith('mamá.', expect.anything());
  expect(l.actual().iluminada).toBeNull();
});

it('el comando de repetir de la actividad gana al del marco y una sílaba elige su ficha', async () => {
  const l = await leccion();
  await l.avanzarAEncontrar();
  const contenedor = vi.fn();
  await act(() => matchCommand(['otra vez'], [{ phrases: ['otra vez'], label: 'Marco', run: contenedor }, ...commands])?.run());
  expect(contenedor).not.toHaveBeenCalled();
  const ronda = l.actual().ronda!;
  await act(() => matchCommand([ronda.objetivo], commands)?.run());
  expect(l.actual().ronda).not.toBe(ronda);
});
