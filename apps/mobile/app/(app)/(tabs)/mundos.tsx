import { Mundos } from '../../../src/features/mundos/mundos.vista';
import { useMundosModelo } from '../../../src/features/mundos/modelo';

export default function MundosScreen() {
  return <Mundos {...useMundosModelo()} />;
}
