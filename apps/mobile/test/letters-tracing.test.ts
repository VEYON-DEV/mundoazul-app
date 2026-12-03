import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { GLIFOS, glifoDe } from '../src/features/actividades/letras/glifos';
import { evaluarTrazo, muestrearGlifo } from '../src/features/actividades/letras/trazo';
import { useTrazo } from '../src/features/actividades/letras/use-trazo';
import { probarHook } from './letters-hook-harness';

const guia = muestrearGlifo(glifoDe('A')!);
const lineas = guia.map(({ puntos }) => puntos);
it('acepta la tinta sobre todos los trazos', () => {
  expect(evaluarTrazo(guia, lineas)).toBe('bien');
});
it('acepta el orden y el sentido invertidos', () => {
  expect(evaluarTrazo(guia, lineas.map((puntos) => [...puntos].reverse()).reverse())).toBe('bien');
});
it('distingue tinta lejos de la pauta', () => {
  expect(evaluarTrazo(guia, [[{ x: 4, y: 0 }]])).toBe('lejos');
});
it('espera el resto cuando solo hay tinta parcial cerca de la guía', () => {
  const puntos = lineas[0]!;
  expect(evaluarTrazo(guia, [puntos.slice(0, Math.floor(puntos.length / 2))])).toBe('falta');
});
it('un toque satisface el punto de la i', () => {
  const [asta, punto] = muestrearGlifo(glifoDe('i')!);
  expect(evaluarTrazo([asta!, punto!], [asta!.puntos, [punto!.inicio]])).toBe('bien');
});
it.each([
  ['a', 'a', [0]],
  ['u', 'u', [0]],
  ['e', 'c', [0]],
  ['O', 'C', [0]],
] as const)('no acepta %s con solo los trazos indicados de %s', (objetivo, dibujada, indices) => {
  const modelo = muestrearGlifo(glifoDe(objetivo)!);
  const tinta = muestrearGlifo(glifoDe(dibujada)!);
  expect(evaluarTrazo(modelo, indices.map((i) => tinta[i]!.puntos))).toBe('falta');
});
it.each(['a', 'b', 'e', 'm', 'ñ', 't', 'O', 'M'])('acepta %s completa con temblor, sin exigir orden ni sentido', (letra) => {
  const modelo = muestrearGlifo(glifoDe(letra)!);
  for (const fase of [0, 1, 2, 3]) {
    const tinta = modelo.map(({ puntos }, trazo) => {
      return puntos.map(({ x, y }, i) => ({
        x: x + 0.13 * Math.sin(i * 0.85 + trazo + fase),
        y: y + 0.11 * Math.cos(i * 0.8 + trazo + fase),
      })).reverse();
    }).reverse();
    expect(evaluarTrazo(modelo, tinta)).toBe('bien');
  }
});
it('acepta todos los glifos completos', () => {
  const rechazados = Object.entries(GLIFOS).filter(([, glifo]) => {
    const modelo = muestrearGlifo(glifo);
    return evaluarTrazo(modelo, modelo.map(({ puntos }) => puntos)) !== 'bien';
  }).map(([letra]) => letra);
  expect(rechazados).toEqual([]);
});
it('cada glifo se mantiene dentro de su ancho y de la pauta', () => {
  const fuera = Object.entries(GLIFOS).flatMap(([letra, glifo]) => muestrearGlifo(glifo)
    .flatMap(({ puntos }) => puntos.filter(({ x, y }) => x < -1e-9 || x > glifo.ancho + 1e-9 || y < -0.5 || y > 3))
    .map((punto) => ({ letra, ...punto })));
  expect(fuera).toEqual([]);
});

let cleanup: (() => PromiseLike<void>) | undefined;
afterEach(async () => { await cleanup?.(); cleanup = undefined; vi.unstubAllGlobals(); });

async function trazar() {
  const hook = await probarHook(() => useTrazo([glifoDe('a')!, glifoDe('b')!]));
  cleanup = hook.desmontar;
  return {
    ...hook,
    fallar: () => act(() => { hook.actual().empezar(6, 6); hook.actual().soltar(); }),
  };
}
it('activa la demostración al segundo fallo', async () => {
  const trazo = await trazar();
  await trazo.fallar();
  expect(trazo.actual().demostrar).toBe(false);
  await trazo.fallar();
  expect(trazo.actual().demostrar).toBe(true);
});
it('al tercer fallo acepta la letra y avanza a la siguiente con tinta limpia', async () => {
  const trazo = await trazar();
  for (let n = 0; n < 3; n++) await trazo.fallar();
  expect(trazo.actual()).toMatchObject({ indice: 1, tinta: [], intentos: 0, demostrar: false, primerIntento: 0 });
});
