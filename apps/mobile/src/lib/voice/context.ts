import type { AvatarConfig } from '@mundoazul/shared';
import type { CompanionPhase } from '../../../modules/companion/types';
import { createContext, useContext } from 'react';
import type { MicPermission } from './stt';
import type { CompanionControls } from '../../../modules/companion/types';
import type { GuidanceStart } from './companion-session';
import type { CaptureCameraFrame } from './turn-camera';

/*
 * Contexto de la voz, aparte del proveedor: así las piezas visuales (la cabeza
 * del personaje, el kit) usan la voz sin importar el proveedor que a su vez
 * las dibuja.
 */

export interface VoiceApi {
  avatar: AvatarConfig | null;
  headPhase: CompanionPhase;
  headPhrase: string;
  /** The head has already met its hold threshold; do not add another delay. */
  headHoldStart(): void;
  headHoldEnd(): void;
  companion: CompanionControls;
  /**
   * Enciende Acompañarme para guiar en otra app (Android), con lo que la persona quiere hacer allí,
   * por ejemplo «WhatsApp: mandar una foto a tu familia». Mientras acompaña, tu personaje lo recibe
   * en cada turno, y al salir de MundoAzul le dice el primer paso sin esperar que le hable (una vez).
   * Pide los permisos del sistema que falten; si falta mostrarse sobre otras apps devuelve setup y
   * abre Ayuda del personaje (con { openSetup: false } no navega: la actividad muestra su propio paso).
   * started: ya flota sobre otras apps (si ya acompañaba, solo cambia lo que guía);
   * unavailable: este celular o esta cuenta no pueden ahora.
   */
  startGuidance: (goal: string, opts?: { openSetup?: boolean }) => Promise<GuidanceStart>;
  /** Olvida lo que guía Acompañarme (y un pedido pendiente). Si ya acompaña, sigue encendido sin meta. */
  clearGuidance: () => void;
  /** Tu personaje dice el texto en voz alta. interrupt (por defecto true) corta lo que estaba diciendo. */
  speak: (text: string, opts?: { interrupt?: boolean; explicit?: boolean }) => Promise<boolean>;
  stop: () => void;
  speaking: boolean;
  /** Pregunta y abre un turno de respuesta al terminar de hablar. */
  prompt: (text: string) => void;
  /** Saludo de casa admitido por el servidor; escucha solo tras confirmar su reproducción. */
  greet: (text:string,beforeListen:()=>Promise<boolean>)=>Promise<boolean>;
  thinking: boolean;
  /** Conversación activa; las actividades pueden pausar su avance mientras atiendes. */
  interacting: boolean;
  /** Empieza a escuchar una orden (botón del micrófono). Si ya escucha, termina la frase. */
  listen: () => void;
  listening: boolean;
  preparing: boolean;
  micHeld: boolean;
  /** Cancela el dictado y descarta sus resultados, sin ejecutar una orden parcial. */
  cancelListening: () => void;
  screenReaderEnabled: boolean;
  reduceMotion: boolean;
  /** La persona tiene la voz activada (se puede apagar en Yo). */
  enabled: boolean;
  /** Este celular puede pasar voz a texto. */
  canListen: boolean;
  /** «Hey» local se puede usar en este celular (Android 13+ o iOS). */
  wakeSupported: boolean;
  /** En este momento está atento a «Hey». */
  wakeListening: boolean;
  micPermission: MicPermission;
  /** Pide el permiso del micrófono (diálogo del sistema si todavía se puede). */
  requestMic: () => Promise<boolean>;
  /** Abre la tarjeta del asistente para escribirle (si no se puede o no se quiere hablar). */
  write: () => void;
  /** Registra el CameraView enfocado y listo. La función devuelta lo desregistra. */
  registrarCamara: (capturar: CaptureCameraFrame) => () => void;
  camaraActiva: boolean;
  /** La API anunció que el modelo puede mirar una foto en este turno. */
  camaraDisponible: boolean;
}

const noop = () => {};
const fallback: VoiceApi = {
  avatar: null, headPhase: 'idle', headPhrase: '', headHoldStart: noop, headHoldEnd: noop,
  companion: { supported: false, active: false, starting: false, overlayAllowed: false, portraitReady: false, message: '', start: noop, stop: noop, openSettings: noop },
  startGuidance: async () => 'unavailable',
  clearGuidance: noop,
  speak: async () => false,
  stop: noop,
  speaking: false,
  prompt: noop,
  greet:async()=>false,
  thinking: false,
  interacting: false,
  listen: noop,
  listening: false,
  preparing: false,
  micHeld: false,
  cancelListening: noop,
  screenReaderEnabled: false,
  reduceMotion: false,
  enabled: false,
  canListen: false,
  wakeSupported: false,
  wakeListening: false,
  micPermission: 'undetermined',
  requestMic: async () => false,
  write: noop,
  registrarCamara: () => noop,
  camaraActiva: false,
  camaraDisponible: false,
};
export const VoiceContext = createContext<VoiceApi>(fallback);
/** Aparte para que lo que se va escuchando no vuelva a dibujar toda la app. */
export const TranscriptContext = createContext('');

/** La voz de tu personaje: hablar, escuchar y su estado. */
export function useVoice(): VoiceApi {
  return useContext(VoiceContext);
}

/** Lo que se va escuchando mientras la persona habla. */
export function useVoiceTranscript(): string {
  return useContext(TranscriptContext);
}
