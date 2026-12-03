import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import type { VoicePersona } from '@mundoazul/shared';
import { MUSIC_TRACKS } from '../../../lib/music/scene-catalog';
import { localSpeechSource } from '../../../lib/voice/local-speech';
import { splitSpeech } from '../../../lib/voice/speech-text';
import { WALK_CUES } from './walk-narration';

/** Prepare only bundled assets, no Fish or other provider requests. */
export async function walkAssets(voice: VoicePersona, signal: AbortSignal) {
  // A background session may outlive Expo's disposable asset cache.
  const folder = new Directory(Paths.document, 'walk-audio');
  await folder.create({ idempotent: true, intermediates: true });
  const retain = async (uri: string) => {
    const source = new File(uri);
    const target = new File(folder, source.name);
    if (!target.exists || target.size !== source.size) await source.copy(target, { overwrite: true });
    if (signal.aborted) throw new Error('walk-assets-cancelled');
    return target.uri;
  };
  const asset = Asset.fromModule(MUSIC_TRACKS.carefree.source);
  if (!asset.localUri) await asset.downloadAsync();
  if (signal.aborted || !asset.localUri) throw new Error('walk-assets-unavailable');
  const cues: Record<string, string[]> = {};
  for (const [key, text] of Object.entries(WALK_CUES)) {
    const uris: string[] = [];
    for (const part of splitSpeech(text)) {
      const source = await localSpeechSource(part, voice, signal);
      if (!source || !source.uri.startsWith('file://')) throw new Error('walk-guide-unavailable');
      uris.push(await retain(source.uri));
    }
    cues[key] = uris;
  }
  return { music: await retain(asset.localUri), cues };
}
