import { describe, expect, it } from 'vitest';
import { expressiveSpeech } from '../src/lib/voice/speech-style';
import { splitSpeech } from '../src/lib/voice/speech-text';
describe('expresión de narración', () => {
  it('mantiene calma en avisos de seguridad aunque empiecen con ánimo', () => {
    expect(expressiveSpeech('¡Vamos! Si te duele el pecho, detente y descansa.')).toBe('[calm] ¡Vamos! Si te duele el pecho, detente y descansa.');
    expect(expressiveSpeech('¡Muy bien!')).toBe('[encouraging] ¡Muy bien!');
    expect(expressiveSpeech('[angry] Hola')).toBe('[friendly] Hola');
  });
  it('conserva el límite de400 caracteres del contrato Fish tras dividir las frases', () => {
    for (const part of splitSpeech('Camina con calma y mira al frente. '.repeat(100))) {
      expect(expressiveSpeech(part).length).toBeLessThanOrEqual(400);
    }
  });
});
