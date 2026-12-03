import { Cuaderno } from '../../../src/features/notebook/cuaderno.vista';
import { useCuadernoModelo } from '../../../src/features/notebook/modelo';

export default function CuadernoScreen() {
  return <Cuaderno {...useCuadernoModelo()} />;
}
