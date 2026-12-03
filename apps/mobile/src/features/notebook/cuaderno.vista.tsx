import { CuadernoVista } from '../../ui/pantallas/Cuaderno';
import type { CuadernoProps } from './modelo';

export function Cuaderno(modelo: CuadernoProps) {
  return <CuadernoVista {...modelo} />;
}
