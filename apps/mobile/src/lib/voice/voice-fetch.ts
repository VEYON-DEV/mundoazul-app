import { fetch as nativeFetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { fetch as bufferedFetch } from 'whatwg-fetch';
import type { SpeechFetch } from './speech-source';

/** Native streaming is required for SSE. Small control replies use RN's buffered body:
 * Expo also replaces global fetch, so controls explicitly use the RN XHR implementation.
 * expo/fetch on Android can lose body completion when abort races received headers. */
export const voiceFetch: SpeechFetch = (url, init) => {
  const headers = new Headers(init.headers);
  const streaming = headers.get('accept')?.split(',')
    .some(value => value.split(';')[0]?.trim().toLowerCase() === 'text/event-stream');
  if (Platform.OS === 'web') return fetch(url, init);
  if (streaming) return nativeFetch(url, init);
  // Header implementations can differ across runtimes; pass a plain header map.
  const bufferedHeaders: Record<string, string> = {};
  headers.forEach((value, name) => { bufferedHeaders[name] = value; });
  return bufferedFetch(url, { ...init, headers: bufferedHeaders });
};
