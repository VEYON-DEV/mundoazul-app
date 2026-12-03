import type { AvatarConfig, IslandId } from '@mundoazul/shared';
import type { RefObject } from 'react';
import type { EscenaUso } from './escena-encuadres';

export interface EscenaVivaProps {
  avatar: AvatarConfig;
  island: IslandId;
  uso: EscenaUso;
  owner: symbol;
  allowCaptureOverlap?: boolean;
  onListo(listo: boolean): void;
}

export interface EscenaSurfaceProps extends Omit<EscenaVivaProps, 'owner' | 'allowCaptureOverlap'> {
  dispose: RefObject<(() => Promise<unknown> | void) | null>;
  onContextCreate(): void;
}
