import { describe, expect, it } from 'vitest';
import { glintStep, type GlintInput } from '../src/ui/energy-glint';

/** Lo que pasa en Mi Mundo de un render al siguiente; devuelve en qué pasos brilló la insignia. */
function glints(changes: Partial<GlintInput>[]): number[] {
  let seen: number | undefined;
  let now: GlintInput = { value: undefined, focused: true, onScreen: true, still: false };
  const played: number[] = [];
  changes.forEach((change, i) => {
    now = { ...now, ...change };
    const step = glintStep(seen, now);
    seen = step.seen;
    if (step.play) played.push(i);
  });
  return played;
}

describe('el brillo de la Energía Azul', () => {
  it('no brilla al cargar ni cuando la energía baja; sí cuando sube a la vista', () => {
    expect(glints([{ value: 12 }, { value: 12 }, { value: 9 }, { value: 15 }])).toEqual([3]);
  });

  it('lo que llega bajo la pantalla de carga cuenta como primera carga', () => {
    expect(glints([{ onScreen: false }, { value: 10 }, { value: 12 }, { onScreen: true }])).toEqual([]);
  });

  it('con Mi Mundo tapado por una actividad junta las subidas y brilla una sola vez al volver', () => {
    const played = glints([{ value: 10 }, { focused: false }, { value: 15 }, { value: 20 }, { focused: true }, { focused: false }, { focused: true }]);
    expect(played).toEqual([4]);
  });

  it('la recompensa de una actividad hecha dentro de una isla brilla al salir de la isla, no antes', () => {
    const played = glints([
      { value: 10 },
      { onScreen: false }, // entras a una isla: la insignia no está
      { focused: false }, // empiezas una actividad
      { value: 15 }, // la recompensa
      { focused: true }, // vuelves a la isla
      { onScreen: true }, // sales de la isla
      { onScreen: false },
      { onScreen: true },
    ]);
    expect(played).toEqual([5]);
  });

  it('al volver no brilla si la energía quedó igual o más baja que la que viste', () => {
    expect(glints([{ value: 10 }, { focused: false }, { value: 18 }, { value: 6 }, { focused: true }, { value: 8 }])).toEqual([5]);
    expect(glints([{ value: 10 }, { onScreen: false }, { value: 10 }, { onScreen: true }])).toEqual([]);
  });

  it('con movimiento reducido nunca brilla, y al quitarlo no aparece un brillo viejo', () => {
    const played = glints([
      { value: 10, still: true },
      { value: 14 },
      { focused: false },
      { value: 20 },
      { focused: true },
      { still: false },
      { focused: false },
      { focused: true },
      { value: 21 },
    ]);
    expect(played).toEqual([8]);
  });

  it('al vaciarse los datos (cerrar sesión) olvida lo visto: la cuenta nueva no destella', () => {
    expect(glints([{ value: 40 }, { value: undefined }, { value: 80 }])).toEqual([]);
    expect(glints([{ value: 10 }, { focused: false }, { value: 30 }, { value: undefined }, { value: 50 }, { focused: true }])).toEqual([]);
  });
});
