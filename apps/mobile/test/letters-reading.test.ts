import { LETTER_LESSON_IDS, LETTER_LESSONS, LETTER_READING_ROUNDS } from '@mundoazul/shared';
import { describe, expect, it } from 'vitest';
import {
  avanzarRondaLectura, estadoFichaLectura, iniciarLectura, palabrasIlustradas, responderLectura, resultadoLectura, rondasLectura,
} from '../src/features/actividades/letras/lectura-modelo';

const random = () => 0.42;

describe('rondas de lectura', () => {
  it.each([{ hechas: [] }, { hechas: ['vocales-1'] }, { hechas: ['vocales-1', 'vocales-2', 'p'] }] as const)(
    'Lee y elige usa cinco palabras distintas y tres dibujos distintos con $hechas', ({ hechas }) => {
      const rondas = rondasLectura('lee-y-elige', hechas, random);
      expect(new Set(rondas.map(({ palabra }) => palabra)).size).toBe(5);
      for (const { opciones, correcta, palabra } of rondas) {
        expect(new Set(opciones.map(({ dibujo }) => dibujo)).size).toBe(3);
        expect(new Set(opciones.map(({ texto }) => texto)).size).toBe(3);
        expect(opciones.find(({ id }) => id === correcta)?.texto).toBe(palabra);
      }
    },
  );

  it('usa primero las palabras aprendidas y admite los build ilustrados sin repetir una palabra clave', () => {
    const rondas = rondasLectura('lee-y-elige', ['qu', 'v', 'p'], random);
    expect(rondas.map(({ palabra }) => palabra).sort()).toEqual(['llave', 'papa', 'queso', 'quinua', 'vaso']);
    expect(rondas.flatMap(({ opciones }) => opciones).every(({ texto }) => rondas.some(({ palabra }) => palabra === texto))).toBe(true);
  });

  it('asigna el dibujo de plato a la primera palabra ilustrada, con prioridad para las palabras clave', () => {
    const aprendidas = palabrasIlustradas(['trabadas-l', 'ge']);
    expect(aprendidas.filter(({ dibujo }) => dibujo === 'plato').map(({ texto }) => texto)).toEqual(['guiso']);
    expect(palabrasIlustradas(['trabadas-l']).find(({ dibujo }) => dibujo === 'plato')?.texto).toBe('plato');
    const todas = palabrasIlustradas(LETTER_LESSON_IDS);
    expect(new Set(todas.map(({ dibujo }) => dibujo)).size).toBe(todas.length);
  });

  it.each([['ll', 'pollo', 'll'], ['ch', 'leche', 'ch'], ['qu', 'queso', 'qu'], ['rr', 'arroz', 'rr']] as const)(
    'deja un solo hueco para el grafema completo de %s', (leccion, palabra, letra) => {
      const ronda = rondasLectura('completa-palabra', ['vocales-1', 'vocales-2', leccion], random)
        .find((ronda) => ronda.palabra === palabra)!;
      expect(ronda.hueco?.replace('_', letra)).toBe(palabra);
      expect(ronda.opciones.find(({ id }) => id === ronda.correcta)?.texto).toBe(letra);
    },
  );

  it.each([
    ['kilo', ['qu', 'kwx'], ['qu']],
    ['vaso', ['b', 'v'], ['b']],
    ['zapato', ['s', 'z'], ['s']],
    ['gente', ['j', 'ge'], ['j']],
    ['ají', ['g', 'j'], ['g']],
    ['yuca', ['ll', 'y'], ['ll']],
    ['queso', ['qu', 'kwx'], ['k']],
    ['cebolla', ['s', 'z', 'ce'], ['s', 'z']],
    ['casa', ['c', 'kwx'], ['k']],
  ] as const)('descarta los distractores homófonos para %s', (palabra, hechas, homofonos) => {
    // Este sorteo conserva el orden del banco y pone los distractores del caso entre los primeros.
    const ronda = rondasLectura('completa-palabra', hechas, () => 0.99).find((ronda) => ronda.palabra === palabra)!;
    expect(ronda.opciones).toHaveLength(3);
    for (const homofono of homofonos) expect(ronda.opciones.map(({ texto }) => texto)).not.toContain(homofono);
  });

  it.each([['casa', ['s', 'c'], 's'], ['queso', ['c', 'qu'], 'c'], ['gato', ['g', 'j'], 'j']] as const)(
    'conserva el distractor para %s cuando la vocal hace que suene distinto', (palabra, hechas, distractor) => {
      const ronda = rondasLectura('completa-palabra', hechas, () => 0.99).find((ronda) => ronda.palabra === palabra)!;
      expect(ronda.opciones.map(({ texto }) => texto)).toContain(distractor);
    },
  );

  it.each(['lee-y-elige', 'completa-palabra'] as const)('%s conserva la cantidad de rondas exigida con cualquier avance del currículo', (modo) => {
    const historiales = [
      [],
      ...LETTER_LESSON_IDS.map((_, indice) => LETTER_LESSON_IDS.slice(0, indice + 1)),
      ...LETTER_LESSON_IDS.map((id) => [id]),
    ];
    for (const hechas of historiales) {
      for (const semilla of [0, 0.42, 0.99]) {
        const rondas = rondasLectura(modo, hechas, () => semilla);
        expect(rondas, `${hechas.length} lecciones, sorteo ${semilla}`).toHaveLength(LETTER_READING_ROUNDS);
        expect(new Set(rondas.map(({ palabra }) => palabra)).size).toBe(LETTER_READING_ROUNDS);
        for (const { opciones } of rondas) expect(new Set(opciones.map(({ texto }) => texto)).size).toBe(3);
      }
    }
  });

  it('nunca completa otra palabra del currículo y prefiere letras aprendidas', () => {
    const todas = LETTER_LESSONS.map(({ id }) => id);
    const palabras = new Set(LETTER_LESSONS.flatMap(({ keys, words, build }) => [
      ...keys.map(({ word }) => word.toLowerCase()), ...words.map((word) => word.toLowerCase()),
      ...build.map(({ word }) => word.toLowerCase()),
    ]));
    for (let semilla = 0; semilla < 20; semilla += 1) {
      for (const ronda of rondasLectura('completa-palabra', todas, () => semilla / 20)) {
        for (const { id, texto } of ronda.opciones) {
          const completa = ronda.hueco!.replace('_', texto);
          if (id === ronda.correcta) expect(completa).toBe(ronda.palabra);
          else expect(palabras.has(completa.toLowerCase())).toBe(false);
        }
      }
    }
    const rondas = rondasLectura('completa-palabra', ['vocales-1', 'p', 'm', 's'], random);
    expect(rondas.flatMap(({ opciones }) => opciones).every(({ texto }) => ['a', 'e', 'i', 'p', 'm', 's'].includes(texto))).toBe(true);
  });
});

describe('respuestas de lectura', () => {
  it.each(['lee-y-elige', 'completa-palabra'] as const)('%s señala tras dos fallos y solo puntúa el primer intento', (modo) => {
    const inicial = iniciarLectura(rondasLectura(modo, [], random));
    const ronda = inicial.rondas[0]!;
    const mal = ronda.opciones.find(({ id }) => id !== ronda.correcta)!.id;
    expect(responderLectura(inicial, 'ausente')).toBe(inicial);
    const fallo = responderLectura(inicial, mal);
    expect(estadoFichaLectura(fallo, mal)).toBe('error');
    expect(estadoFichaLectura(fallo, ronda.correcta)).toBe('normal');
    const segundo = responderLectura(fallo, mal);
    expect(estadoFichaLectura(segundo, ronda.correcta)).toBe('senalada');
    let partida = responderLectura(segundo, ronda.correcta);
    expect(estadoFichaLectura(partida, ronda.correcta)).toBe('iluminada');
    expect(responderLectura(partida, ronda.correcta)).toBe(partida);
    expect(resultadoLectura(partida)).toBeNull();
    partida = avanzarRondaLectura(partida);
    for (const siguiente of partida.rondas.slice(1)) {
      partida = avanzarRondaLectura(responderLectura(partida, siguiente.correcta));
    }
    expect(resultadoLectura(partida)).toEqual({ score: 80, data: { aciertos: 4, rondas: 5 } });
  });
});
