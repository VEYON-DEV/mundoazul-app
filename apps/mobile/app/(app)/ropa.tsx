import { Ropa } from '../../src/features/avatar/ropa.vista';
import { useRopaModelo } from '../../src/features/avatar/modelo';

export default function RopaScreen() {
  return <Ropa {...useRopaModelo()} />;
}
