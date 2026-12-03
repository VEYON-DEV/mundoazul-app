/*
 * Módulos nativos de la voz, cargados con cuidado: si el cliente de desarrollo
 * todavía no se reconstruyó con ellos, faltan y la app sigue funcionando con
 * botones (sin voz o con la del celular) en vez de cerrarse al abrir.
 */

function optional<T>(load: () => T): T | null {
  try {
    return load();
  } catch {
    return null;
  }
}

export const Audio = optional(() => require('expo-audio') as typeof import('expo-audio'));
export const DeviceSpeech = optional(() => require('expo-speech') as typeof import('expo-speech'));
export const Recognition = optional(
  () => (require('expo-speech-recognition') as typeof import('expo-speech-recognition')).ExpoSpeechRecognitionModule,
);
