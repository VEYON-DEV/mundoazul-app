import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { useVoice } from '../../lib/voice/context';
import { HablarVista } from '../../ui/pantallas/Hablar';
import type { HablarProps } from './modelo';

export function Hablar(modelo: HablarProps) {
  const { avatar } = useVoice();
  return <HablarVista {...modelo} avatar={avatar ?? DEFAULT_AVATAR} />;
}
