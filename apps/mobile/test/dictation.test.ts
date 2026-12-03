import { describe, expect, it } from 'vitest';
import { DictationTurn } from '../src/lib/voice/dictation-turn';

describe('turno de dictado', () => {
  it('muestra parciales y admite un solo resultado final', () => {
    const dictation = new DictationTurn();
    const turn = dictation.begin();
    expect(dictation.partial(turn, ' abre mis ')).toBe('abre mis');
    expect(dictation.partial(turn, 'abre mis medicinas')).toBe('abre mis medicinas');
    expect(dictation.final(turn, [' abre mis medicinas ', ''])).toEqual(['abre mis medicinas']);
    expect(dictation.final(turn, ['otra orden'])).toBeNull();
    expect(dictation.partial(turn, 'tardío')).toBeNull();
    expect(dictation.finish(turn)).toBeNull();
  });

  it('conserva un parcial para revisión cuando no hubo final', () => {
    const dictation = new DictationTurn();
    const turn = dictation.begin();
    dictation.partial(turn, 'tengo que tomar');
    expect(dictation.final(turn, [' '])).toBeNull();
    expect(dictation.finish(turn)).toBe('tengo que tomar');
    expect(dictation.final(turn, ['resultado tardío'])).toBeNull();
  });

  it('cancelar invalida callbacks y no permite afectar al siguiente dictado', () => {
    const dictation = new DictationTurn();
    const old = dictation.begin();
    dictation.partial(old, 'viejo');
    dictation.cancel();
    expect(dictation.final(old, ['orden cancelada'])).toBeNull();
    const current = dictation.begin();
    expect(dictation.partial(old, 'viejo tardío')).toBeNull();
    expect(dictation.finish(old)).toBeNull();
    expect(dictation.finish(current)).toBe('');
  });
});
