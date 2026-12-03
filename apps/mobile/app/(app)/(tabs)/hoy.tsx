import { Hoy } from '../../../src/features/hoy/hoy.vista';
import { useHoyModelo } from '../../../src/features/hoy/modelo';

export default function HoyScreen() {
  return <Hoy {...useHoyModelo()} />;
}
