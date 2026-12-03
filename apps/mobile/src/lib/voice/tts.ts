import type { VoicePersona } from '@mundoazul/shared';
import { AccessibilityInfo, Platform } from 'react-native';
import { API_URL, authClient } from '../../api/auth-client';
import { Audio, DeviceSpeech } from './native';
import { getVoicePrefs, SPEED_RATE } from './prefs';
import { playStream } from './speech-playback';
import { createSpeechSource, type SpeechSource } from './speech-source';
import { splitSpeech } from './speech-text';
import { localSpeechSource } from './local-speech';
import type { SpeechObservation } from './agent-playback';
import { voiceFetch } from './voice-fetch';

export { splitSpeech } from './speech-text';

const API_REST_MS = 60_000;
const MAX_QUEUE = 12;

interface Item { text: string; voice: VoicePersona; observation?: SpeechObservation; done: (completed: boolean) => void }

/** Cola de voz: URL progresiva de Fish, cancelación y respaldo del dispositivo. */
export class Speaker {
  onSpeaking: (speaking: boolean) => void = () => {};
  last = '';
  private queue: Item[] = [];
  private running = false;
  private abort = new AbortController();
  private generation = 0;
  private apiRestUntil = 0;
  private selectedVoice = getVoicePrefs().voice;
  private finishDevice: (() => void) | null = null;
  private deviceVoice: Promise<{ language: string; voice?: string }> | null = null;
  private screenReader = false;
  private readerChanged = false;
  private backgroundAllowed = false;
  // Protege los saludos que llegan antes de que el hook del proveedor esté listo.
  private readonly accessibilityReady = AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
    if (!this.readerChanged) this.screenReader = enabled;
  }).catch(() => {});

  get isSpeaking(): boolean { return this.running || this.queue.length > 0; }
  /** Changes only when playback is deliberately stopped, never on a transient phrase failure. */
  get cancellationVersion(): number { return this.generation; }
  /** Account changes and retired personal context must not leave a new local replay available. */
  forget():void { this.last=''; }

  setBackgroundAllowed(allowed: boolean): void {
    if (this.backgroundAllowed === allowed) return;
    this.backgroundAllowed = allowed;
    if (!allowed) this.stop();
    void this.playbackMode();
  }

  setScreenReaderEnabled(enabled: boolean): void {
    this.readerChanged = true;
    if (enabled && !this.screenReader) this.stop();
    this.screenReader = enabled;
  }

  /** La voz automática cede al lector de pantalla; una reproducción pedida puede forzarla. */
  async speak(text: string, interrupt = true, explicit = false, observation?: SpeechObservation): Promise<boolean> {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return false;
    const voice = getVoicePrefs().voice;
    if (voice !== this.selectedVoice) {
      this.stop();
      this.selectedVoice = voice;
      this.apiRestUntil = 0;
    }
    this.last = observation?.ephemeral ? '' : clean;
    if (interrupt) this.stop();
    const generation = this.generation;
    await this.accessibilityReady;
    if (generation !== this.generation || voice !== getVoicePrefs().voice) return false;
    if (!getVoicePrefs().enabled || (this.screenReader && !explicit)) { observation?.notPlayed?.(); return false; }
    const positions: number[] = [];
    const parts = splitSpeech(clean).map((part, index) => new Promise<boolean>((resolve) => {
      positions[index] = 0;
      const observed: SpeechObservation | undefined = observation ? { ...observation, progress: milliseconds => {
        positions[index] = Math.max(positions[index] ?? 0, milliseconds);
        observation.progress?.(positions.reduce((sum, value) => sum + value, 0));
      } } : undefined;
      this.queue.push({ text: part, voice, done: resolve, ...(observed ? { observation: observed } : {}) });
    }));
    while (this.queue.length > MAX_QUEUE) this.queue.shift()?.done(false);
    if (!this.running) void this.run();
    return (await Promise.all(parts)).every(Boolean);
  }

  stop(): void {
    this.generation += 1;
    this.abort.abort();
    this.abort = new AbortController();
    for (const item of this.queue.splice(0)) item.done(false);
    void DeviceSpeech?.stop().catch(() => {});
    this.finishDevice?.();
  }

  private async run() {
    this.running = true;
    this.onSpeaking(true);
    let ahead: { text: string; voice: VoicePersona; turnId?: string; signal: AbortSignal; source: Promise<SpeechSource | null> } | null = null;
    try {
      while (this.queue.length) {
        const item = this.queue.shift()!;
        if (item.voice !== getVoicePrefs().voice) { item.done(false); continue; }
        const signal = this.abort.signal;
        const reuse = ahead && ahead.text === item.text && ahead.voice === item.voice && ahead.turnId === item.observation?.turnId
          && !ahead.signal.aborted && Date.now() >= this.apiRestUntil;
        const pending = ahead;
        if (pending && !reuse) void pending.source.then((source) => source?.close());
        const source = await (reuse && pending ? pending.source : this.load(item.text, signal, item.voice, item.observation?.turnId));
        ahead = null;
        let completed = false;
        let played = 0;
        const progress = (milliseconds: number) => { played = Math.max(played, milliseconds); item.observation?.progress?.(played); };
        try {
          if (signal.aborted) continue;
          const next = this.queue[0];
          if (next) ahead = { text: next.text, voice: next.voice, ...(next.observation?.turnId ? { turnId: next.observation.turnId } : {}),
            signal, source: this.load(next.text, signal, next.voice, next.observation?.turnId) };
          await this.playbackMode();
          if (signal.aborted) continue;
          const rate = SPEED_RATE[getVoicePrefs().speed];
          const result = source && Audio
            ? await playStream(() => Audio!.createAudioPlayer(null, {
              updateInterval: 250, downloadFirst: false, crossOrigin: 'use-credentials',
              preferredForwardBufferDuration: 1, allowsExternalPlayback: false,
            }), source, signal, rate, item.text.length, progress, item.observation?.started)
            : 'failed';
          completed = result === 'finished';
          if (result === 'failed' && !signal.aborted && played === 0) {
            if (source && source.origin !== 'local') this.apiRestUntil = Date.now() + API_REST_MS;
            completed = await this.playDevice(item.text, signal, rate, () => item.observation?.unmeasured?.(), item.observation?.started);
          }
        } finally {
          void source?.close();
          item.done(completed && !signal.aborted);
        }
      }
    } finally {
      this.running = false;
      this.onSpeaking(false);
      const pending = ahead as { source: Promise<SpeechSource | null> } | null;
      if (pending) void pending.source.then((source) => source?.close());
    }
  }

  private async load(text: string, signal: AbortSignal, voice: VoicePersona, turnId?: string): Promise<SpeechSource | null> {
    if (!Audio || signal.aborted) return null;
    const local = await localSpeechSource(text, voice, signal);
    if (local || signal.aborted) return local;
    if (Date.now() < this.apiRestUntil) return null;
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), 7000);
    const cancel = () => deadline.abort();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      const cookie = Platform.OS === 'web' ? undefined : await authClient.getCookie();
      const source = await createSpeechSource(text, deadline.signal, {
        baseUrl: API_URL, fetcher: voiceFetch,
        web: Platform.OS === 'web', voice, ...(cookie ? { cookie } : {}), ...(turnId ? { turnId } : {}),
      });
      if (signal.aborted) { void source.close(); return null; }
      // Cancelar una frase también cancela cualquier preparación anticipada.
      const close = () => { void source.close(); };
      signal.addEventListener('abort', close, { once: true });
      return { ...source, close: async () => { signal.removeEventListener('abort', close); await source.close(); } };
    } catch {
      if (!signal.aborted && voice === getVoicePrefs().voice) this.apiRestUntil = Date.now() + API_REST_MS;
      return null;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    }
  }

  private async playbackMode() {
    await Audio?.setAudioModeAsync({
      playsInSilentMode: true, allowsRecording: false, shouldPlayInBackground: this.backgroundAllowed, interruptionMode: 'duckOthers',
    }).catch(() => {});
  }

  private playDevice(text: string, signal: AbortSignal, rate: number, unmeasured: () => void, started?: () => void): Promise<boolean> {
    return new Promise((resolve) => {
      if (!DeviceSpeech || signal.aborted) return resolve(false);
      const finish = (completed = false) => {
        clearTimeout(watchdog);
        signal.removeEventListener('abort', cancel);
        if (this.finishDevice === cancel) this.finishDevice = null;
        resolve(completed);
      };
      const cancel = () => finish(false);
      const watchdog = setTimeout(cancel, text.length / 9 * 1000 / rate + 6000);
      this.finishDevice = cancel;
      signal.addEventListener('abort', cancel, { once: true });
      void this.pickDeviceVoice().then(({ language, voice }) => {
        if (signal.aborted || this.finishDevice !== cancel) return;
        unmeasured(); // Device speech exposes no media position. A timer would fabricate a playback receipt.
        DeviceSpeech!.speak(text, { language, ...(voice ? { voice } : {}), rate,
          onStart: started, onDone: () => finish(true), onStopped: cancel, onError: cancel });
      }).catch(cancel);
    });
  }

  private pickDeviceVoice() {
    this.deviceVoice ??= (async () => {
      const voices = (await DeviceSpeech?.getAvailableVoicesAsync().catch(() => [])) ?? [];
      for (const lang of ['es-pe', 'es-us', 'es-419', 'es-mx', 'es-es']) {
        const found = voices.filter((v) => v.language.replace('_', '-').toLowerCase() === lang)
          .sort((a, b) => Number(b.quality === 'Enhanced') - Number(a.quality === 'Enhanced'))[0];
        if (found) return { language: found.language, voice: found.identifier };
      }
      return { language: 'es-US' };
    })();
    return this.deviceVoice;
  }
}
