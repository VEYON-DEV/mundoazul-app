import { Voz } from '../../src/features/account/voz.vista';
import { useVozModelo } from '../../src/features/account/modelo';

export default function VozScreen() {
  return <Voz {...useVozModelo()} />;
}
