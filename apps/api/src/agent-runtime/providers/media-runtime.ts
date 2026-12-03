import type { AgentRole, AgentRuntimeSnapshot, VoicePersona } from '@mundoazul/shared';
import type { Env } from '../../env.js';
import type { AgentIdentity } from '../conversation/ports.js';
import type { AgentAttemptStore } from '../postgres/attempts.js';
import { RuntimeConfigurationFailure } from '../runtime/validation.js';
import { fishAudioStream, type SynthesizeStream } from '../../voz/fish-audio.js';
import { groqTranscriber, pcmHasSpeech } from '../../voz/groq-stt.js';
import type { LanguageUsage } from '../engine/model.js';

/** Credential binding and paid-attempt admission are server-owned; the app receives no provider key. */
export class AgentMediaRuntime {
  constructor(private readonly env: Env, private readonly attempts: AgentAttemptStore) {}
  private model(runtime: AgentRuntimeSnapshot, role: 'stt' | 'tts') {
    const model = runtime.configuration.models.find(item => item.id === runtime.configuration[role].model_id);
    const provider = runtime.configuration.providers.find(item => item.id === model?.provider_id);
    if (!model || !provider?.enabled || model.lifecycle?.state === 'retired' || !model.roles.includes(role)
      || provider.adapter !== (role === 'stt' ? 'groq' : 'fish') || provider.credential_ref !== provider.adapter) {
      throw new RuntimeConfigurationFailure('provider_unavailable');
    }
    return { model, provider };
  }
  check(runtime: AgentRuntimeSnapshot, role: 'stt' | 'tts'): void {
    this.model(runtime, role);
    if (!(role === 'stt' ? this.env.GROQ_API_KEY : this.env.FISH_AUDIO_API_KEY)) throw new RuntimeConfigurationFailure('provider_unavailable');
  }
  synthesis(identity: AgentIdentity, runtime: AgentRuntimeSnapshot, voice: VoicePersona, turnId?: string) {
    const { model, provider } = this.model(runtime, 'tts');
    if (!this.env.FISH_AUDIO_API_KEY || provider.base_url !== 'https://api.fish.audio') throw new RuntimeConfigurationFailure('provider_unavailable');
    const voiceId = voice === 'masculina' ? this.env.FISH_AUDIO_VOICE_ID_MALE : voice === 'femenina'
      ? this.env.FISH_AUDIO_VOICE_ID_FEMALE : runtime.configuration.tts.voice_id;
    const source = fishAudioStream({ apiKey: this.env.FISH_AUDIO_API_KEY, model: model.remote_id, voiceId });
    const attempts = this.attempts;
    const stream: SynthesizeStream = async (text, signal) => (async function* () {
      signal.throwIfAborted();
      const id = await attempts.admit(identity, turnId ? { id: turnId } : null, runtime, 'tts');
      const started = performance.now();
      let first: number | undefined, completed = false, failed = false;
      const usage = { characters: Array.from(text).length, utf8Bytes: Buffer.byteLength(text), requests: 1 };
      try {
        for await (const chunk of await source(text, signal, voiceId)) {
          signal.throwIfAborted(); first ??= performance.now() - started; yield chunk;
        }
        signal.throwIfAborted(); completed = true;
      } catch (error) { failed = true; throw error; }
      finally {
        await attempts.settle(identity, id, { status: completed ? 'completed' : signal.aborted || !failed ? 'unknown' : 'failed',
          usage: completed ? usage : {}, durationMs: performance.now() - started, ...(first === undefined ? {} : { firstOutputMs: first }),
          ...(completed ? {} : { code: signal.aborted ? 'cancelled' : 'provider_unavailable' }) });
      }
    })();
    return { stream, voiceId, cacheNamespace: `${provider.id}:${model.remote_id}:${runtime.configuration.tts.style}` };
  }
  async transcribe(identity: AgentIdentity, runtime: AgentRuntimeSnapshot, pcm: Uint8Array, signal: AbortSignal): Promise<string> {
    if (!pcmHasSpeech(pcm)) return '';
    const { model, provider } = this.model(runtime, 'stt');
    if (!this.env.GROQ_API_KEY) throw new RuntimeConfigurationFailure('provider_unavailable');
    return this.run(identity, runtime, 'stt', { audioSeconds: pcm.byteLength / 32000, requests: 1 }, signal,
      () => groqTranscriber(this.env.GROQ_API_KEY!, fetch, { model: model.remote_id,
        language: runtime.configuration.stt.language, baseUrl: provider.base_url })(pcm, signal));
  }
  private async run<T>(identity: AgentIdentity, runtime: AgentRuntimeSnapshot, role: AgentRole, usage: LanguageUsage,
    signal: AbortSignal, execute: () => Promise<T>): Promise<T> {
    signal.throwIfAborted(); const id = await this.attempts.admit(identity, null, runtime, role), started = performance.now();
    let succeeded = false;
    try { const result = await execute(); succeeded = true; return result; }
    finally { await this.attempts.settle(identity, id, { status: succeeded ? 'completed' : signal.aborted ? 'unknown' : 'failed', usage: succeeded ? usage : {},
      durationMs: performance.now() - started, ...(succeeded ? {} : { code: signal.aborted ? 'cancelled' : 'provider_unavailable' }) }); }
  }
}
