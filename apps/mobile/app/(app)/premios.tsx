import { Premios } from '../../src/features/premios/premios.vista';
import { usePremiosModelo } from '../../src/features/premios/modelo';

export default function PremiosScreen() {
  return <Premios {...usePremiosModelo()} />;
}
