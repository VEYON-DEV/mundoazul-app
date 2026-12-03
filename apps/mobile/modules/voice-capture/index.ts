import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export interface PcmSnapshot { audio: string; bytes: number }
export interface CaptureEvent { id: string; active: boolean; bytes: number; rms: number; reason?: string }
export interface PcmCapture {
  start(id: string): Promise<void>;
  startForCompanion?(id: string, sessionId: string, epoch: number): Promise<void>;
  /** Dentro de la app, el turno que abrió un «hola» (su número): empieza con lo dicho junto al llamado. */
  startAfterWake?(id: string, wake: number): Promise<void>;
  snapshot(id: string): Promise<PcmSnapshot>;
  stop(id: string): Promise<PcmSnapshot>;
  cancel(id: string): Promise<void>;
  addListener(name: 'capture', callback: (event: CaptureEvent) => void): { remove(): void };
}
export const pcmCapture = Platform.OS === 'android' ? requireOptionalNativeModule<PcmCapture>('MundoVoiceCapture') : null;
