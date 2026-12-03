import { CuadernoPagina } from '../../../src/features/notebook/cuaderno-pagina.vista';
import { useCuadernoPaginaModelo } from '../../../src/features/notebook/modelo';

export default function CuadernoPaginaScreen() {
  return <CuadernoPagina {...useCuadernoPaginaModelo()} />;
}
