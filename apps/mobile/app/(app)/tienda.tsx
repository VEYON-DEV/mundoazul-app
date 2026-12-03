import { Tienda } from '../../src/features/tienda/tienda.vista';
import { useTiendaModelo } from '../../src/features/tienda/modelo';

export default function TiendaScreen() {
  return <Tienda {...useTiendaModelo()} />;
}
