import { describe, expect, it } from 'vitest';
import { MeasureBoard } from '../src/ui/measure-board';

// Como el valor compartido de Reanimated en el celular: lo que se asigna
// llega al hilo de la interfaz recién después, y leerlo antes devuelve lo viejo.
function nativeShared() {
  let latest: number[] = [];
  let queued: number[] | null = null;
  return {
    get value() {
      return latest;
    },
    set value(next: number[]) {
      queued = next;
    },
    flush() {
      if (queued) latest = queued;
      queued = null;
    },
  };
}

const PINS = ['armario:inicio', 'radio:voz', 'reloj:ritmo', 'campana:avisos', 'planeta:mundos'];

describe('medidas de varias etiquetas a la vez', () => {
  it('cinco onLayout antes de que la interfaz se ponga al día conservan las cinco medidas', () => {
    const shared = nativeShared();
    const board = new MeasureBoard(shared, 2);
    board.setKeys(PINS);
    shared.flush();
    PINS.forEach((key, i) => board.measure(key, 100 + i, 52));
    shared.flush();
    expect(shared.value).toEqual([100, 52, 101, 52, 102, 52, 103, 52, 104, 52]);
  });

  it('copiar el valor compartido para cambiar un lugar perdía todas menos la última (la falla de la casa)', () => {
    const shared = nativeShared();
    PINS.forEach((_, i) => {
      const next = [...shared.value];
      next[i * 2] = 100 + i;
      next[i * 2 + 1] = 52;
      shared.value = next;
    });
    shared.flush();
    expect(shared.value.filter((v) => v > 0)).toEqual([104, 52]);
  });

  it('al cambiar de rincón cada medida sigue a su etiqueta; las nuevas esperan su medida', () => {
    const shared = nativeShared();
    const board = new MeasureBoard(shared, 2);
    board.setKeys(PINS);
    PINS.forEach((key, i) => board.measure(key, 100 + i, 52));
    board.setKeys(['planeta:mundos', 'llave:salir', 'armario:inicio']);
    shared.flush();
    expect(shared.value).toEqual([104, 52, 0, 0, 100, 52]);
  });

  it('una medida igual a la anterior no vuelve a publicar', () => {
    let writes = 0;
    const board = new MeasureBoard(
      {
        get value() {
          return [];
        },
        set value(_: number[]) {
          writes++;
        },
      },
      1,
    );
    board.setKeys(['ojos']);
    board.measure('ojos', 120);
    board.measure('ojos', 120);
    expect(writes).toBe(2);
  });
});
