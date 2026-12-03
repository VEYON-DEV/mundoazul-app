import { createHash } from 'node:crypto';
import { agentConfigurationSchema, type AgentConfiguration, type AgentCredentialMetadata, type AgentRole } from '@mundoazul/shared';

export class RuntimeConfigurationFailure extends Error {
  constructor(readonly code: 'invalid_configuration' | 'conflict' | 'forbidden' | 'not_found' | 'provider_unavailable') { super(code); }
}
/** Same canonical object ordering/CAS semantics as Peluchia runtime/validation.ts. */
export function canonicalRuntime(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalRuntime).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => `${JSON.stringify(key)}:${canonicalRuntime(item)}`).join(',')}}`;
  return JSON.stringify(value);
}
export const runtimeDigest = (value: AgentConfiguration): string => createHash('sha256').update(canonicalRuntime(value)).digest('hex');
function invalid(): never { throw new RuntimeConfigurationFailure('invalid_configuration'); }
const unique = (values: readonly string[]) => { if (new Set(values).size !== values.length) invalid(); };
export const LLM_ROLES = ['conversation', 'curator', 'checkpoint', 'avatar'] as const;

/** Structural invariants shared by Ops and trusted editorial releases; no credential lookup. */
export function parseBoundedRuntime(value:unknown):AgentConfiguration {
  const parsed = agentConfigurationSchema.safeParse(value);
  if (!parsed.success || Buffer.byteLength(JSON.stringify(value)) > 65 * 1024) invalid();
  const config = parsed.data!;
  unique(config.providers.map(p => p.id)); unique(config.models.map(m => m.id));
  unique(config.editorial.skills.map(s => s.key)); unique(config.tools.map(t => t.name));
  return config;
}

export function validateRuntime(value: unknown, bindings: readonly AgentCredentialMetadata[], installedTools: readonly string[]): AgentConfiguration {
  const config=parseBoundedRuntime(value);
  for (const provider of config.providers) {
    const binding = bindings.find(item => item.ref === provider.credential_ref);
    const url = new URL(provider.base_url);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
      || !binding?.adapters.includes(provider.adapter) || !binding.allowed_origins.includes(url.origin)) invalid();
  }
  for (const model of config.models) {
    if (!config.providers.some(p => p.id === model.provider_id)) invalid();
    unique(model.roles); unique(model.capabilities.reasoning_efforts);
    if (model.capabilities.default_reasoning !== null && !model.capabilities.reasoning_efforts.includes(model.capabilities.default_reasoning)) invalid();
    if (model.pricing) unique(model.pricing.components.map(c => c.unit));
    const replacement = model.lifecycle?.replacement_model_id;
    if (replacement && (replacement === model.id || !config.models.some(item => item.id === replacement
      && item.lifecycle?.state !== 'retired' && item.roles.some(role => model.roles.includes(role))))) invalid();
  }
  for (const tool of config.tools) {
    if (!installedTools.includes(tool.name) || (!tool.enabled && !tool.reason?.trim()) || (tool.enabled && tool.reason !== null)) invalid();
  }
  for (const role of [...LLM_ROLES, 'stt', 'tts'] as const) validateSlot(config, role, bindings);
  return structuredClone({ ...config, tools: [...config.tools].sort((a, b) => a.name.localeCompare(b.name)) });
}

function validateSlot(config: AgentConfiguration, role: AgentRole, bindings: readonly AgentCredentialMetadata[]): void {
  const slot = config[role];
  const model = config.models.find(item => item.id === slot.model_id);
  const provider = config.providers.find(item => item.id === model?.provider_id);
  if (!model || !provider || !model.roles.includes(role) || model.lifecycle?.state === 'retired') invalid();
  if (!provider.enabled || !bindings.some(item => item.ref === provider.credential_ref && item.available)) {
    throw new RuntimeConfigurationFailure('provider_unavailable');
  }
  if (role === 'stt') {
    if (provider.adapter !== 'groq') invalid();
    return;
  }
  if (role === 'tts') {
    if (provider.adapter !== 'fish' || !/^[a-f0-9]{32}$/i.test(config.tts.voice_id) || config.tts.style !== 'neutral') invalid();
    return;
  }
  const llm = config[role];
  const effort = llm.reasoning === 'auto' ? model.capabilities.default_reasoning : llm.reasoning;
  const nativeEfforts = provider.adapter === 'groq' ? ['low', 'medium', 'high']
    : provider.adapter === 'together' ? ['none'] : provider.adapter === 'google' ? ['none', 'minimal', 'low', 'medium', 'high']
    : provider.adapter === 'anthropic' ? ['none', 'low', 'medium', 'high', 'xhigh', 'max']
    : ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
  if (provider.adapter === 'fish' || effort === null || !model.capabilities.reasoning_efforts.includes(effort)
    || (provider.adapter === 'google' && /(?:^|\/)gemini-[34]/i.test(model.remote_id) && effort === 'none')
    || !nativeEfforts.includes(effort) || (provider.adapter === 'openai-chat' && role === 'conversation' && effort !== 'none')
    || (provider.adapter === 'anthropic' && ['minimal'].includes(effort))
    || llm.max_output_tokens > model.capabilities.max_output_tokens
    || llm.max_context_tokens > model.capabilities.context_tokens || llm.max_context_tokens <= llm.max_output_tokens
    || (llm.temperature !== null && (!model.capabilities.temperature || provider.adapter === 'anthropic'))
    || (role === 'conversation' && (!model.capabilities.tools || !model.capabilities.streaming))
    || (role === 'avatar' && (!model.capabilities.images || !model.capabilities.tools))
    || (['curator', 'checkpoint', 'avatar'].includes(role) && !model.capabilities.structured_output)) invalid();
}
