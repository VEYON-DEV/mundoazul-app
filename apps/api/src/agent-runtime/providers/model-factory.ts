import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createGroq } from '@ai-sdk/groq';
import { createOpenAI } from '@ai-sdk/openai';
import { createTogetherAI } from '@ai-sdk/togetherai';
import type { AgentRuntimeSnapshot } from '@mundoazul/shared';
import type { Env } from '../../env.js';
import type { StepModel, LanguageProvider } from '../engine/model.js';
import { RuntimeConfigurationFailure } from '../runtime/validation.js';
import { boundedStepFetch, companionStep, supportsToolResultImages } from './companion-step.js';

export class AgentModelFactory {
  constructor(private readonly env: Env, private readonly transport: typeof fetch = fetch) {}
  create(snapshot: AgentRuntimeSnapshot, role: 'conversation' | 'curator' | 'checkpoint' | 'avatar'): StepModel {
    const config = snapshot.configuration;
    const slot = config[role];
    const model = config.models.find(item => item.id === slot.model_id);
    const provider = config.providers.find(item => item.id === model?.provider_id);
    const keys: Record<string, string | undefined> = { anthropic: this.env.ANTHROPIC_API_KEY,
      google: this.env.GOOGLE_GENERATIVE_AI_API_KEY, groq: this.env.GROQ_API_KEY, fish: this.env.FISH_AUDIO_API_KEY,
      openai: this.env.OPENAI_API_KEY, together: this.env.TOGETHER_API_KEY };
    const apiKey = provider && keys[provider.credential_ref];
    if (!provider?.enabled || !model || !apiKey || model.lifecycle?.state === 'retired' || !model.roles.includes(role)) {
      throw new RuntimeConfigurationFailure('provider_unavailable');
    }
    const effort = slot.reasoning === 'auto' ? model.capabilities.default_reasoning ?? 'none' : slot.reasoning;
    const http = boundedStepFetch(this.transport);
    const options = { apiKey, baseURL: provider.base_url, fetch: http };
    const kind: LanguageProvider = provider.adapter === 'openai-responses' || provider.adapter === 'openai-chat' ? 'openai'
      : provider.adapter === 'fish' ? (() => { throw new RuntimeConfigurationFailure('invalid_configuration'); })() : provider.adapter;
    const protocol = provider.adapter === 'openai-chat' ? 'chat' : 'responses';
    const sdk = kind === 'anthropic' ? createAnthropic(options).languageModel(model.remote_id)
      : kind === 'google' ? createGoogleGenerativeAI(options).languageModel(model.remote_id)
      : kind === 'openai' ? (protocol === 'chat' ? createOpenAI(options).chat(model.remote_id) : createOpenAI(options).responses(model.remote_id))
      : kind === 'together' ? createTogetherAI(options).languageModel(model.remote_id)
      : createGroq({ ...options, fetch: groqFetch(http) }).languageModel(model.remote_id);
    const policy = { contextWindowTokens: model.capabilities.context_tokens, maxContextTokens: slot.max_context_tokens,
      maxImages:role==='avatar'?32:2,maxImageBytes:role==='avatar'?16*1024*1024:8*1024*1024 };
    return { provider: provider.id, model: model.remote_id, maxOutputTokens: slot.max_output_tokens,
      images: model.capabilities.images, ...policy,
      toolResultImages: model.capabilities.images && model.capabilities.tools && supportsToolResultImages(kind, model.remote_id, protocol),
      step: companionStep(sdk, kind, effort, protocol, slot.temperature ?? undefined, model.capabilities.images, policy) };
  }
}
/** Keep the same GPT-OSS compatibility boundary as the Peluchia adapter. */
function groqFetch(transport: typeof fetch): typeof fetch {
  return (input, init) => {
    if (typeof init?.body !== 'string') return transport(input, init);
    const body: unknown = JSON.parse(init.body);
    if (!body || typeof body !== 'object' || !('model' in body) || typeof body.model !== 'string'
      || !body.model.startsWith('openai/gpt-oss-')) return transport(input, init);
    return transport(input, { ...init, body: JSON.stringify({ ...body, include_reasoning: false }) });
  };
}
