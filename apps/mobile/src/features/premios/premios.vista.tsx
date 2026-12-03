import { PremiosVista } from '../../ui/pantallas/Premios';
import type { PremiosProps } from './modelo';

export function Premios(modelo: PremiosProps) {
  return <PremiosVista {...modelo} />;
}
