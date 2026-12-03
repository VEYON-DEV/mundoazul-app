import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { useMe } from '../../api/queries';
import { CuentaVista } from '../../ui/pantallas/Cuenta';
import type { CuentaProps } from './modelo';

export function Cuenta(modelo: CuentaProps) {
  const avatar = useMe().data?.avatar ?? DEFAULT_AVATAR;
  return <CuentaVista {...modelo} avatar={avatar} />;
}
