import { Yo } from '../../../src/features/yo/yo.vista';
import { useYoModelo } from '../../../src/features/yo/modelo';

export default function YoScreen() {
  return <Yo {...useYoModelo()} />;
}
