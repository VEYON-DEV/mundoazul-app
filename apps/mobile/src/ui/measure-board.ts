import { useLayoutEffect, useMemo } from 'react';

/*
 * Medidas de varias etiquetas (onLayout), publicadas juntas en un valor
 * compartido de Reanimated.
 *
 * En el celular, asignar `shared.value` desde React solo encarga el cambio al
 * hilo de la interfaz: leerlo enseguida devuelve todavía el arreglo anterior.
 * Cuando varias etiquetas se miden en el mismo instante, copiar `shared.value`,
 * cambiar un lugar y asignarlo pierde todas las medidas menos la última (en la
 * casa solo quedaba la marca de «Mis mundos»). Aquí las medidas se juntan del
 * lado de JS, por la clave estable de cada etiqueta, y se publica siempre el
 * arreglo completo: nunca se vuelve a leer el valor compartido.
 */

/** Lo único que se usa del valor compartido: se escribe, nunca se lee. */
export interface Published {
  value: number[];
}

export class MeasureBoard {
  private readonly sizes = new Map<string, readonly number[]>();
  private keys: readonly string[] = [];

  /** `stride`: cuántos números mide cada etiqueta (ancho, o ancho y alto). */
  constructor(
    private readonly target: Published,
    private readonly stride: number,
  ) {}

  /** Las etiquetas que hay ahora, en el orden en que se leen sus medidas. */
  setKeys(keys: readonly string[]) {
    this.keys = keys;
    this.publish();
  }

  measure(key: string, ...values: number[]) {
    const before = this.sizes.get(key);
    if (before && before.every((v, i) => v === values[i])) return;
    this.sizes.set(key, values);
    this.publish();
  }

  /** Lo no medido todavía queda en 0 (su marca no se muestra hasta medirse). */
  private publish() {
    const zero = new Array<number>(this.stride).fill(0);
    this.target.value = this.keys.flatMap((key) => this.sizes.get(key) ?? zero);
  }
}

/** Un MeasureBoard que sigue las etiquetas de cada render (antes de que lleguen sus onLayout). */
export function useMeasureBoard(target: Published, keys: readonly string[], stride: number): MeasureBoard {
  const board = useMemo(() => new MeasureBoard(target, stride), [target, stride]);
  useLayoutEffect(() => board.setKeys(keys), [board, keys]);
  return board;
}
