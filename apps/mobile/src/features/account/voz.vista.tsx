import { VozVista } from '../../ui/pantallas/Voz';
import type { VozProps } from './modelo';

export function Voz(modelo: VozProps) {
  return <VozVista {...modelo} />;
}
