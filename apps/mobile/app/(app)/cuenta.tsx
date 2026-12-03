import { Cuenta } from '../../src/features/account/cuenta.vista';
import { useCuentaModelo } from '../../src/features/account/modelo';

export default function CuentaScreen() {
  return <Cuenta {...useCuentaModelo()} />;
}
