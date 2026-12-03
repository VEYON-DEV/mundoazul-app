import { type ActivityId, activitiesOf, type IslandId } from '@mundoazul/shared';
import type { Pt } from './kit';

/*
 * Estaciones: dónde vive cada actividad dentro de su isla. Son datos, no
 * reglas: elegir una estación solo mueve a tu personaje y a la cámara; la
 * actividad empieza cuando la persona lo pide. Coordenadas locales de la isla,
 * medidas sobre lo que arma cada builder (islands/*.ts).
 */

export interface StationSpec {
  activity: ActivityId;
  /** Camino desde el final de la ruta de entrada (sobre veredas libres); el último punto es donde se para tu personaje. */
  path: readonly Pt[];
  /** Lo que representa la actividad (la biblioteca, el celular gigante…), con su altura: ahí flota su marca. */
  at: readonly [number, number, number];
}

const SPECS: Partial<Record<IslandId, readonly StationSpec[]>> = {
  mente: [
    // La biblioteca: leer y recordar la lista.
    { activity: 'lista-compras', path: [[2.2, -2.8], [0.8, -3.7]], at: [-1, 3.9, -5.4] },
    // Las mesas de juego.
    { activity: 'parejas', path: [[7.4, -0.2]], at: [7.4, 1.1, -1.4] },
  ],
  movimiento: [
    // Las máquinas de ejercicio sobre el piso de caucho.
    { activity: 'rutina', path: [[9.0, -3.8]], at: [11.0, 2.3, -4.2] },
    // La salida de la pista, bajo el arco de meta: el círculo y la marca quedan en el mismo
    // lugar. Llega por la pista desde el costado para no cruzar el poste del arco (z 1.9).
    { activity: 'caminata', path: [[1.2, 3.0], [0, 3.0]], at: [0, 2.9, 3.0] },
    // Junto a la esfera de energía, en la vereda que sube a ella: ahí se mide tu fuerza.
    { activity: 'terapia', path: [[7.0, 0.0], [6.2, -1.2]], at: [6.8, 2.0, -2.2] },
  ],
  digital: [
    // La pantalla gigante de la plaza.
    { activity: 'estafa', path: [[-1.0, 2.6], [-7.4, 0.6]], at: [-9.6, 3.0, 0.2] },
    // La cabina donde se aprende a usar el celular.
    { activity: 'mensaje', path: [[1.8, 0.2], [0.4, -5.0]], at: [-1, 4.3, -6.4] },
    // El celular gigante para la foto.
    { activity: 'foto-familiar', path: [[6.4, 1.6], [11.0, -2.4]], at: [10.6, 3.4, -4.5] },
  ],
  tiempo: [
    // La farmacia.
    { activity: 'medicinas', path: [[3.6, 2.4], [5.8, 1.8], [6.6, -7.0]], at: [7.6, 4.4, -9.6] },
    // El calendario gigante de la plaza.
    { activity: 'agenda', path: [[-0.4, 4.6], [-6.2, 4.4]], at: [-8.5, 4.4, 3.0] },
  ],
  vida: [
    // El pozo de agua.
    { activity: 'agua', path: [[4.4, 4.6], [-9.6, 4.6], [-10.4, 2.9]], at: [-11.8, 2.8, 1.4] },
    // El comedor con su cocina.
    { activity: 'plato', path: [[4.4, 4.6], [0.4, 4.6], [0.0, 1.4]], at: [-1.0, 3.6, -1.6] },
  ],
  conocimiento: [
    // La puerta del castillo-biblioteca.
    { activity: 'letras', path: [[4.6, -2.6], [6.2, -5.3]], at: [6.2, 4.6, -8.4] },
    // Delante de la pizarra grande.
    { activity: 'escribir', path: [[-1.4, 1.6], [-5.6, 1.6]], at: [-7.4, 3.2, 0.2] },
    // Junto a la mesa del cuaderno gigante.
    { activity: 'mi-nombre', path: [[5.4, 1.2], [7.8, 0.6]], at: [9.6, 2.0, -0.8] },
  ],
};

/**
 * Estaciones de una isla en el orden del catálogo (el mismo de la lista).
 * Una actividad sin lugar propio queda en el centro de interés de la isla.
 */
export function stationsOf(island: IslandId, heart: readonly [number, number, number]): StationSpec[] {
  const specs = SPECS[island] ?? [];
  return activitiesOf(island).map(
    (a) => specs.find((s) => s.activity === a.id) ?? { activity: a.id, path: [], at: [heart[0], heart[1] + 2, heart[2]] },
  );
}
