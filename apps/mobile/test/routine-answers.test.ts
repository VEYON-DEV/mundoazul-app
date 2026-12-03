import { describe, expect, it } from 'vitest';
import { cameraChoice } from '../src/features/actividades/movimiento/routine-answers';

describe('invitación de cámara', () => {
  it.each(['No', 'No gracias', 'sin cámara', 'no quiero usar la cámara', 'prefiero sin cámara', 'no quiero que me veas', 'sin cámara, por favor'])('%s siempre rechaza la cámara', (text) => {
    expect(cameraChoice(text)).toBe(false);
  });
  it.each(['sí', 'sí, acompáñame', 'con cámara', 'hagámoslo juntos'])('%s acepta explícitamente', (text) => {
    expect(cameraChoice(text)).toBe(true);
  });
  it.each(['no sé si quiero cámara', 'quizá con cámara', 'quiero hacer ejercicio'])('%s no concede cámara', (text) => {
    expect(cameraChoice(text)).toBeNull();
  });
});
