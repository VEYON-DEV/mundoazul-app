import { activitiesOf, ISLANDS, type IslandId, type IslandStatus } from '@mundoazul/shared';

export interface IslaLista {
  id: IslandId;
  nombre: string;
  area: string;
  actividades: number;
}

export function listasDeIslas(states: readonly IslandStatus[]) {
  const current = new Map(states.map(({ id, state }) => [id, state]));
  const islas: IslaLista[] = [];
  const dormidas: IslaLista[] = [];
  for (const island of ISLANDS) {
    const row = { id: island.id, nombre: island.name, area: island.area, actividades: activitiesOf(island.id).length };
    const list = (current.get(island.id) ?? island.initialState) === 'dormida' ? dormidas : islas;
    list.push(row);
  }
  return { islas, dormidas };
}
