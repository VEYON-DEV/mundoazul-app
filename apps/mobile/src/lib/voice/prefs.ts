import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { voicePersonaSchema, type VoicePersona } from '@mundoazul/shared';
export type { VoicePersona } from '@mundoazul/shared';

/*
 * Preferencias de voz guardadas en el celular (en web, en el navegador). Se leen
 * una sola vez al abrir la app, de forma síncrona: la voz arranca ya configurada.
 */

export type VoiceSpeed = 'lenta' | 'normal' | 'rapida';

export interface VoicePrefs {
  /** Tu personaje habla en voz alta. */
  enabled: boolean;
  speed: VoiceSpeed;
  voice: VoicePersona;
  /** "Mini <tu nombre>" despierta a tu personaje (solo con permiso de micrófono). */
  wakeWord: boolean;
}

/** Velocidad de reproducción de cada opción (el tono se mantiene). */
export const SPEED_RATE: Record<VoiceSpeed, number> = { lenta: 0.85, normal: 1, rapida: 1.15 };

const DEFAULTS: VoicePrefs = { enabled: true, speed: 'normal', wakeWord: true, voice: 'predeterminada' };
const KEY = 'mundoazul.voz';

function file() {
  return new File(Paths.document, 'voz.json');
}

function read(): VoicePrefs {
  try {
    const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : file().exists ? file().textSync() : null;
    const saved = raw ? (JSON.parse(raw) as Partial<VoicePrefs>) : {};
    return {
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : DEFAULTS.enabled,
      speed: saved.speed && saved.speed in SPEED_RATE ? saved.speed : DEFAULTS.speed,
      voice: voicePersonaSchema.safeParse(saved.voice).data ?? DEFAULTS.voice,
      wakeWord: typeof saved.wakeWord === 'boolean' ? saved.wakeWord : DEFAULTS.wakeWord,
    };
  } catch {
    return DEFAULTS;
  }
}

let prefs = read();
const listeners = new Set<() => void>();

export function getVoicePrefs(): VoicePrefs {
  return prefs;
}

export function setVoicePrefs(patch: Partial<VoicePrefs>): void {
  prefs = { ...prefs, ...patch };
  for (const l of listeners) l();
  const raw = JSON.stringify(prefs);
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, raw);
    else void file().write(raw).catch(() => {});
  } catch {
    // Sin dónde guardar: se mantiene mientras la app esté abierta.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useVoicePrefs(): VoicePrefs {
  return useSyncExternalStore(subscribe, getVoicePrefs);
}
