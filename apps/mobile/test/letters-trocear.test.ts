import { describe, expect, it } from 'vitest';
import { trocear } from '../src/features/actividades/letras/trocear';

const marcadas = (palabra: string, letras: string | string[]) =>
  trocear(palabra, letras)
    .filter(([, m]) => m)
    .map(([t]) => t);

describe('trocear: resaltar las letras de la lección', () => {
  it('la ñ se resalta sola, sin la vocal de al lado', () => {
    expect(marcadas('piña', 'ñ')).toEqual(['ñ']);
    expect(marcadas('señora.', 'ñ')).toEqual(['ñ']);
    expect(marcadas('años.', 'ñ')).toEqual(['ñ']);
  });

  it('la n no marca la ñ, ni la ñ marca la n', () => {
    expect(marcadas('mañana', 'n')).toEqual(['n']);
    expect(marcadas('mano', 'ñ')).toEqual([]);
  });

  it('las vocales con acento cuentan como su vocal', () => {
    expect(marcadas('mamá', 'a')).toEqual(['a', 'á']);
    expect(marcadas('Ána', 'a')).toEqual(['Á', 'a']);
  });

  it('acepta todas las letras de la lección, primero las más largas', () => {
    expect(marcadas('Compro tres frutas.', ['tr', 'fr'])).toEqual(['tr', 'fr']);
    expect(marcadas('chocolate', ['c', 'ch'])).toEqual(['ch', 'c']);
  });

  it('los trozos siempre reconstruyen la palabra original', () => {
    for (const [palabra, letras] of [
      ['piña', 'ñ'],
      ['señora.', 'ñ'],
      ['¿Mañana?', ['n', 'ñ']],
      ['Pingüino', 'u'],
      ['mamá', 'a'],
    ] as const) {
      expect(trocear(palabra, letras).map(([t]) => t).join('')).toBe(palabra.normalize('NFC'));
    }
  });

  it('sin letras no marca nada', () => {
    expect(trocear('mesa', '')).toEqual([['mesa', false]]);
  });
});
