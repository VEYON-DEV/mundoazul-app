import { describe, expect, it } from 'vitest';
import { tamanoParaMirar } from '../src/features/camara/tamano';

describe('tamanoParaMirar', () => {
  it('elige el tamaño más chico cuyo lado largo llega a 1280 px', () => {
    expect(tamanoParaMirar(['4032x3024', '640x480', '1280x960', '1920x1080'])).toBe('1280x960');
    expect(tamanoParaMirar(['3000x4000', '1440x1080', '2048x1536'])).toBe('1440x1080');
  });
  it('sin ninguno tan grande, usa el más grande que hay', () => {
    expect(tamanoParaMirar(['320x240', '800x600'])).toBe('800x600');
  });
  it('ignora valores raros y devuelve vacío si no hay nada útil', () => {
    expect(tamanoParaMirar(['Photo', '1280x720'])).toBe('1280x720');
    expect(tamanoParaMirar([])).toBe('');
    expect(tamanoParaMirar(['High'])).toBe('');
  });
});
