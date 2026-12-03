import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { useVoice } from '../../lib/voice/context';
import { BarraInferior } from '../../ui/adn';
import type { BarraProps } from './modelo';

/** La barra de abajo, igual en Hoy, Mundos, una isla, el Cuaderno y Yo; al centro, tu cara para hablar. */
export function Barra(props: BarraProps) {
  const { avatar } = useVoice();
  return <BarraInferior {...props} avatar={avatar ?? DEFAULT_AVATAR} />;
}
