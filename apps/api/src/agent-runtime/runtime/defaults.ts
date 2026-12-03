import { agentConfigurationSchema, type AgentConfiguration, type AgentCredentialMetadata, type AgentLlmSlot, type AgentModel } from '@mundoazul/shared';
import type { Env } from '../../env.js';
import { ASSISTANT_INSTRUCTIONS } from '../../asistente/assistant-instructions.js';
import { ASSISTANT_SKILLS } from '../../asistente/skills.generated.js';

export const INSTALLED_AGENT_TOOLS = ['runtime_load_skill', 'world_visit', 'activity_open', 'screen_open', 'phone_guide',
  'recordar', 'preparar_trabajo', 'consultar_trabajos', 'cancelar_trabajo','consultar_cuaderno','anotar_dato','guardar_nombre','crear_objetivo',
  'activar_objetivo','proponer_plan','activar_plan','anotar_nota','registrar_avance','abrir_cuaderno','screen_point','crear_mision','cancelar_mision',
  'crear_mision_charla','cumplir_mision','programar_aviso','cancelar_aviso','acompanar_en_otra_app','abrir_app'] as const;
export function runtimeCredentials(env: Env): AgentCredentialMetadata[] {
  return [
    { ref: 'anthropic', available: Boolean(env.ANTHROPIC_API_KEY), adapters: ['anthropic'], allowed_origins: ['https://api.anthropic.com'] },
    { ref: 'google', available: Boolean(env.GOOGLE_GENERATIVE_AI_API_KEY), adapters: ['google'], allowed_origins: ['https://generativelanguage.googleapis.com'] },
    { ref: 'groq', available: Boolean(env.GROQ_API_KEY), adapters: ['groq'], allowed_origins: ['https://api.groq.com'] },
    { ref: 'fish', available: Boolean(env.FISH_AUDIO_API_KEY), adapters: ['fish'], allowed_origins: ['https://api.fish.audio'] },
    { ref: 'openai', available: Boolean(env.OPENAI_API_KEY), adapters: ['openai-responses', 'openai-chat'], allowed_origins: ['https://api.openai.com'] },
    { ref: 'together', available: Boolean(env.TOGETHER_API_KEY), adapters: ['together'], allowed_origins: ['https://api.together.ai'] },
  ];
}
function model(id: string, provider: string, remote: string, context: number, reasoning: AgentModel['capabilities']['reasoning_efforts']): AgentModel {
  return { id, label: remote, provider_id: provider, remote_id: remote, roles: ['conversation', 'curator', 'checkpoint', 'avatar'],
    capabilities: { images: true, streaming: true, tools: true, structured_output: true, reasoning_efforts: reasoning,
      default_reasoning: provider === 'google' ? 'minimal' : 'none', max_output_tokens: 8192, context_tokens: context, temperature: provider !== 'anthropic' }, pricing: null };
}
/** Seeds only an empty installation. Capability declarations are editable metadata, not a provider probe. */
export function runtimeDefaults(env: Env): AgentConfiguration {
  const selected = env.AVATAR_AI_PROVIDER ?? (env.ANTHROPIC_API_KEY ? 'anthropic' : env.GOOGLE_GENERATIVE_AI_API_KEY ? 'google' : 'anthropic');
  const slot = (maxOutput: number): AgentLlmSlot => ({ model_id: selected, reasoning: 'auto', max_output_tokens: maxOutput,
    max_context_tokens: 147_456, temperature: null });
  const speechCapabilities = { images: false, streaming: false, tools: false, structured_output: false,
    reasoning_efforts: [], default_reasoning: null, max_output_tokens: 8192, context_tokens: 262_144, temperature: false } as const;
  return agentConfigurationSchema.parse({
    providers: [
      { id: 'anthropic', label: 'Anthropic', adapter: 'anthropic', base_url: 'https://api.anthropic.com/v1', credential_ref: 'anthropic', enabled: true },
      { id: 'google', label: 'Google', adapter: 'google', base_url: 'https://generativelanguage.googleapis.com/v1beta', credential_ref: 'google', enabled: true },
      { id: 'groq', label: 'Groq', adapter: 'groq', base_url: 'https://api.groq.com/openai/v1', credential_ref: 'groq', enabled: true },
      { id: 'fish', label: 'Fish Audio', adapter: 'fish', base_url: 'https://api.fish.audio', credential_ref: 'fish', enabled: true },
      { id: 'openai', label: 'OpenAI', adapter: 'openai-responses', base_url: 'https://api.openai.com/v1', credential_ref: 'openai', enabled: true },
      { id: 'together', label: 'Together', adapter: 'together', base_url: 'https://api.together.ai/v1', credential_ref: 'together', enabled: true },
    ],
    models: [model('anthropic', 'anthropic', selected === 'anthropic' ? env.AVATAR_AI_MODEL ?? 'claude-haiku-5-5' : 'claude-haiku-5-5',
      1_000_000, ['none', 'low', 'medium', 'high', 'xhigh', 'max']),
    model('google', 'google', 'gemini-3.5-flash-lite', 1_000_000, ['minimal', 'low', 'medium', 'high']),
    { id: 'groq-whisper', label: 'Whisper en Groq', provider_id: 'groq', remote_id: 'whisper-large-v3-turbo', roles: ['stt'],
      capabilities: { ...speechCapabilities, reasoning_efforts: [] }, pricing: null },
    { id: 'fish-speech', label: 'Fish Audio', provider_id: 'fish', remote_id: env.FISH_AUDIO_MODEL, roles: ['tts'],
      capabilities: { ...speechCapabilities, reasoning_efforts: [] }, pricing: null }],
    conversation: slot(1024), curator: slot(2048), checkpoint: slot(2048), avatar: slot(4096),
    stt: { model_id: 'groq-whisper', language: 'es' },
    tts: { model_id: 'fish-speech', voice_id: env.FISH_AUDIO_VOICE_ID_MALE, style: 'neutral' },
    editorial: { instructions: ASSISTANT_INSTRUCTIONS,
      skills: ASSISTANT_SKILLS.map(skill => ({ key: skill.key, description: skill.description, body: skill.markdown })) }, tools: [],
  });
}
