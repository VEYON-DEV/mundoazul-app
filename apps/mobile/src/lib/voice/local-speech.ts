import { Asset } from 'expo-asset';
import type { VoicePersona } from '@mundoazul/shared';
import type { SpeechSource } from './speech-source';
import { normalizeSpokenText } from './speech-style';

/** MP3 dentro del APK. No prepara sesión HTTP ni llama a Fish al reproducirlo. */
export async function localSpeechSource(text: string, voice: VoicePersona, signal: AbortSignal): Promise<SpeechSource | null> {
  if (signal.aborted) return null;
  try {
    const { LOCAL_SPEECH } = require('./local-speech.generated') as typeof import('./local-speech.generated');
    const id = LOCAL_SPEECH[voice === 'predeterminada' ? 'masculina' : voice]?.[normalizeSpokenText(text)];
    if (id === undefined) return null;
    const asset = Asset.fromModule(id);
    if (!asset.localUri) await asset.downloadAsync();
    if (signal.aborted) return null;
    return { uri: asset.localUri ?? asset.uri, origin: 'local', close: async () => {} };
  } catch { return null; }
}
