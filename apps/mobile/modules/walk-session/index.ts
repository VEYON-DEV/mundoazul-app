import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export interface WalkSnapshot {
  id: string;
  day: string;
  base: number;
  lap: number;
  elapsed: number;
  status: 'caminando' | 'pausa' | 'fin';
  announcing?: boolean;
}
export interface WalkStart {
  id: string;
  day: string;
  base: number;
  music: string;
  cues: Record<string, string[]>;
  musicEnabled: boolean;
  speechEnabled: boolean;
  rate: number;
}
export interface WalkSession {
  start(owner: string, config: string): Promise<WalkSnapshot>;
  status(owner: string): Promise<WalkSnapshot | null>;
  command(owner: string, id: string, action: 'pause' | 'resume' | 'finish' | 'discard'): Promise<WalkSnapshot | null>;
  policy(owner: string, id: string, music: boolean, speech: boolean, duck: 'none' | 'speech' | 'capture'): Promise<void>;
  reconcileOwner(owner: string): Promise<void>;
}
/** Independent playback and monotonic timer; this module never opens a sensor. */
export const walkSession = Platform.OS === 'android' && Number(Platform.Version) >= 26
  ? requireOptionalNativeModule<WalkSession>('MundoWalkSession') : null;
