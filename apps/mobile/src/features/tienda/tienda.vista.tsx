import { TiendaVista } from '../../ui/pantallas/Tienda';
import type { TiendaProps } from './modelo';

export function Tienda(modelo: TiendaProps) {
  return <TiendaVista {...modelo} />;
}
