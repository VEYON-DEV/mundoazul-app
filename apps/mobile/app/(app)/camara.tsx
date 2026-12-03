import { useCamaraModelo } from '../../src/features/camara/modelo';
import { CamaraVista } from '../../src/ui/pantallas/Camara';

/* La cámara con tu personaje. */
export default function CamaraScreen() {
  return <CamaraVista {...useCamaraModelo()} />;
}
