import type { Pt } from './kit';

/*
 * Caminos de tu personaje dentro de una isla: un árbol que nace en el portal,
 * sigue la ruta de entrada hasta su final y de ahí se abre una rama por
 * estación. Ir de un lugar a otro es subir por el árbol hasta el cruce común y
 * bajar: así siempre camina por veredas libres y nunca atraviesa edificios.
 */

export interface Trail {
  pts: Pt[];
  /** Punto anterior en el árbol (−1 en el portal). */
  parent: number[];
  /** Final de la ruta de entrada: su sitio cuando no hay estación elegida. */
  hub: number;
  /** Punto final de cada estación, en el orden de las estaciones. */
  ends: number[];
}

export function buildTrail(route: readonly Pt[], branches: readonly (readonly Pt[])[]): Trail {
  const pts: Pt[] = [...route];
  const parent = route.map((_, i) => i - 1);
  const hub = route.length - 1;
  const ends = branches.map((branch) => {
    let prev = hub;
    for (const p of branch) {
      pts.push(p);
      parent.push(prev);
      prev = pts.length - 1;
    }
    return prev;
  });
  return { pts, parent, hub, ends };
}

/** Puntos a recorrer de `from` a `to`, ambos incluidos. */
export function trailPath(trail: Trail, from: number, to: number): number[] {
  const up = (n: number) => {
    const chain = [n];
    while (trail.parent[chain[chain.length - 1]!]! >= 0) chain.push(trail.parent[chain[chain.length - 1]!]!);
    return chain;
  };
  const a = up(from);
  const b = up(to);
  const meet = a.find((n) => b.includes(n))!;
  return [...a.slice(0, a.indexOf(meet) + 1), ...b.slice(0, b.indexOf(meet)).reverse()];
}
