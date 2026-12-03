import { agentConfigurationSchema, type AgentConfiguration, type AgentModel, type AgentRole } from '@mundoazul/shared';
import { config as configureZod } from 'zod';
import { es } from 'zod/locales';

configureZod(es());

export type LlmRole = 'conversation' | 'curator' | 'checkpoint' | 'avatar';
export type Section = AgentRole | 'instructions' | 'skills' | 'tools' | 'catalog';

export const ROLES: { id: AgentRole; label: string; purpose: string }[] = [
  { id: 'conversation', label: 'Conversación', purpose: 'Responde a la persona en cada turno.' },
  { id: 'curator', label: 'Curador de recuerdos', purpose: 'Elige citas literales para recordar.' },
  { id: 'checkpoint', label: 'Resumen de contexto', purpose: 'Compacta la conversación cuando crece.' },
  { id: 'avatar', label: 'Miniyó (fotos)', purpose: 'Describe fotos para crear el avatar.' },
  { id: 'stt', label: 'Dictado', purpose: 'Convierte la voz de la persona en texto.' },
  { id: 'tts', label: 'Voz', purpose: 'Convierte la respuesta en audio.' },
];

export const isLlmRole = (role: AgentRole): role is LlmRole => role !== 'stt' && role !== 'tts';

/** Valor actual de una sección dentro del documento completo. */
export function readSection(config: AgentConfiguration, section: Section): unknown {
  if (section === 'instructions') return config.editorial.instructions;
  if (section === 'skills') return config.editorial.skills;
  if (section === 'catalog') return { providers: config.providers, models: config.models };
  return config[section];
}

/** Documento completo con una sola sección reemplazada; el resto queda como en la última lectura. */
export function applySection(config: AgentConfiguration, section: Section, value: unknown): AgentConfiguration {
  if (section === 'instructions') return { ...config, editorial: { ...config.editorial, instructions: value as string } };
  if (section === 'skills') return { ...config, editorial: { ...config.editorial, skills: value as AgentConfiguration['editorial']['skills'] } };
  if (section === 'catalog') {
    const catalog = value as Pick<AgentConfiguration, 'providers' | 'models'>;
    return { ...config, providers: catalog.providers, models: catalog.models };
  }
  return { ...config, [section]: value } as AgentConfiguration;
}

/** JSON canónico (claves ordenadas) para comparar secciones sin depender del orden del servidor. */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => (item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : item));
}

export const sameValue = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);

export interface Issue { path: string; message: string }

/** Validación con el mismo esquema del servidor, antes de enviar. */
export function validate(config: AgentConfiguration): Issue[] {
  const result = agentConfigurationSchema.safeParse(config);
  if (result.success) return [];
  return result.error.issues.slice(0, 8).map(issue => ({ path: issue.path.join('.'), message: issue.message }));
}

export const INSTRUCTIONS_MAX = 6000;
export const SKILLS_MAX = 16;

export const SLOT_MAX_OUTPUT = 8192;
export const SLOT_MAX_CONTEXT = 262_144;
export const PRESSURE_MIN_INPUT = 128_000;

/** Límites de un slot LLM según el modelo elegido. */
export function slotLimits(model: AgentModel | undefined) {
  return {
    maxOutput: Math.min(SLOT_MAX_OUTPUT, model?.capabilities.max_output_tokens ?? SLOT_MAX_OUTPUT),
    maxContext: Math.min(SLOT_MAX_CONTEXT, model?.capabilities.context_tokens ?? SLOT_MAX_CONTEXT),
    efforts: ['auto', ...(model?.capabilities.reasoning_efforts ?? [])] as const,
    temperature: model?.capabilities.temperature ?? false,
  };
}

export const modelsForRole = (config: AgentConfiguration, role: AgentRole): AgentModel[] =>
  config.models.filter(model => model.roles.includes(role));

export function roleSummary(config: AgentConfiguration, role: AgentRole): string {
  const slot = config[role];
  const model = config.models.find(item => item.id === slot.model_id);
  const name = model?.label ?? `${slot.model_id} (no está en el catálogo)`;
  if (role === 'stt') return `${name} · idioma ${config.stt.language}`;
  if (role === 'tts') return `${name} · estilo ${config.tts.style}`;
  const llm = config[role];
  return `${name} · razonamiento ${llm.reasoning} · salida ${llm.max_output_tokens.toLocaleString('es-PE')}`;
}
