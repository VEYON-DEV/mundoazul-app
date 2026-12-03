import type { IslandId } from '@mundoazul/shared';
import type { IconName } from '../ui/icons';

/** Ícono propio de cada isla, para su tarjeta y su insignia. */
export const ISLAND_ICON: Record<IslandId, IconName> = {
  ciudad: 'casa',
  movimiento: 'zapatilla',
  mente: 'arbol',
  digital: 'celular',
  tiempo: 'reloj',
  vida: 'hoja',
  vinculos: 'corazon',
  conocimiento: 'faro',
  autonomia: 'llave',
};
