import { z } from 'zod';
import { screenImageSchema, screenObservationSchema } from './screen-observation.js';
import { companionGoalSchema } from './assistant.js';

export const agentEffortSchema = z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
export const agentRoleSchema = z.enum(['conversation', 'curator', 'checkpoint', 'avatar', 'stt', 'tts']);
export const agentAdapterSchema = z.enum(['anthropic', 'google', 'groq', 'together', 'openai-responses', 'openai-chat', 'fish']);
const alias = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}$/);
const reason = z.string().trim().min(1).max(280);
export const agentPricingSchema = z.object({
  currency: z.literal('USD'),
  components: z.array(z.object({
    unit: z.enum(['inputTokens', 'outputTokens', 'cachedInputTokens', 'reasoningTokens', 'audioSeconds', 'characters', 'utf8Bytes', 'requests']),
    price: z.number().min(0).max(1e9), per: z.number().positive().max(1e12),
    minimum: z.number().min(0).max(1e12), increment: z.number().positive().max(1e12),
  }).strict()).min(1).max(8),
  source_url: z.url().startsWith('https://').max(2048), checked_at: z.iso.datetime(),
}).strict();
export const agentProviderSchema = z.object({
  id: alias, label: z.string().trim().min(1).max(120), adapter: agentAdapterSchema,
  base_url: z.url().max(2048), credential_ref: alias, enabled: z.boolean(),
}).strict();
export const agentModelSchema = z.object({
  id: alias, label: z.string().trim().min(1).max(120), provider_id: alias,
  remote_id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:/@+-]{0,159}$/), roles: z.array(agentRoleSchema).min(1).max(6),
  capabilities: z.object({ images: z.boolean(), streaming: z.boolean(), tools: z.boolean(), structured_output: z.boolean(),
    reasoning_efforts: z.array(agentEffortSchema).max(7), default_reasoning: agentEffortSchema.nullable(),
    max_output_tokens: z.number().int().min(1).max(10_000_000), context_tokens: z.number().int().min(1).max(100_000_000),
    temperature: z.boolean(),
  }).strict(), pricing: agentPricingSchema.nullable(),
  lifecycle: z.object({ state: z.enum(['deprecated', 'retired']), replacement_model_id: alias.nullable(), reason,
    changed_at: z.iso.datetime() }).strict().optional(),
}).strict();
export const agentLlmSlotSchema = z.object({ model_id: alias,
  reasoning: z.enum(['auto', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']),
  max_output_tokens: z.number().int().min(1).max(8192), temperature: z.number().min(0).max(2).nullable(),
  max_context_tokens: z.number().int().min(1024).max(262_144),
}).strict();
export const agentConfigurationSchema = z.object({
  providers: z.array(agentProviderSchema).min(1).max(20), models: z.array(agentModelSchema).min(1).max(80),
  conversation: agentLlmSlotSchema, curator: agentLlmSlotSchema, checkpoint: agentLlmSlotSchema, avatar: agentLlmSlotSchema,
  stt: z.object({ model_id: alias, language: z.enum(['es', 'en', 'auto']) }).strict(),
  tts: z.object({ model_id: alias, voice_id: z.string().min(1).max(200), style: z.enum(['neutral', 'happy', 'sad']) }).strict(),
  editorial: z.object({ instructions: z.string().trim().min(1).max(6000), skills: z.array(z.object({
    key: alias, description: z.string().max(200), body: z.string().trim().min(1).max(16_000),
  }).strict()).max(16) }).strict(),
  tools: z.array(z.object({ name: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/), enabled: z.boolean(),
    reason: reason.nullable(), changed_at: z.iso.datetime() }).strict()).max(64),
}).strict();
export type AgentConfiguration = z.infer<typeof agentConfigurationSchema>;
export type AgentModel = z.infer<typeof agentModelSchema>;
export type AgentProvider = z.infer<typeof agentProviderSchema>;
export type AgentRole = z.infer<typeof agentRoleSchema>;
export type AgentEffort = z.infer<typeof agentEffortSchema>;
export type AgentLlmSlot = z.infer<typeof agentLlmSlotSchema>;
export interface AgentRuntimeSnapshot { configuration: AgentConfiguration; digest: string; updated_at: string; revision: number }
export interface AgentCredentialMetadata { ref: string; available: boolean; adapters: AgentProvider['adapter'][]; allowed_origins: string[] }
export interface AgentRuntimeResponse extends AgentRuntimeSnapshot { credentials: AgentCredentialMetadata[] }
export const agentConfigurationUpdateSchema = z.object({ configuration: agentConfigurationSchema,
  expected_digest: z.string().regex(/^[a-f0-9]{64}$/), reason }).strict();
export const agentPlaybackSchema = z.object({ heardMs: z.number().int().min(0).max(600_000).nullable(), interrupted: z.boolean(),
  completedText: z.string().max(8000).optional(), notPlayed: z.literal(true).optional() }).strict();
/** Turnos que inicia la app, no la persona: al salir de MundoAzul con Acompañarme encendido para una meta. */
export const AGENT_TURN_TRIGGERS = ['companion_start'] as const;
/**
 * Acompañando sin imagen de su pantalla, por qué (lo sabe el celular): off, la apagó; permission, falta
 * «Guía de MundoAzul» en Accesibilidad; unsupported, Android anterior a 11; protected, la app no deja
 * tomar la imagen; magnified, la lupa del celular está activa; failed, esta vez no se pudo.
 */
export const SCREEN_UNAVAILABLE = ['off', 'permission', 'unsupported', 'protected', 'magnified', 'failed'] as const;
export type ScreenUnavailable = (typeof SCREEN_UNAVAILABLE)[number];
export const CAMERA_SCREEN = '/camara';
export const CAMERA_FRAME_MAX_BYTES = 600_000;
export const CAMERA_FRAME_MAX_BASE64 = 4 * Math.ceil(CAMERA_FRAME_MAX_BYTES / 3);
export const CAMERA_FRAME_MAX_PIXELS = 3_000_000;
export const cameraFrameSchema = screenImageSchema.extend({
  data: z.string().min(4).max(CAMERA_FRAME_MAX_BASE64).regex(/^[A-Za-z0-9+/]+={0,2}$/)
    .refine(data => data.length % 4 === 0, 'Envía una foto JPEG en base64 válido.'),
});
export type CameraFrame = z.infer<typeof cameraFrameSchema>;
export const agentTurnRequestSchema = z.object({ text: z.string().trim().max(8000), clientTurnId: z.uuid(),
  /** Sin texto: la app lo inició (no es habla) y el servidor lo guarda como contexto de la app. */
  trigger: z.enum(AGENT_TURN_TRIGGERS).optional(),
  surface: z.enum(['app', 'companion']), interruptedTurnId: z.uuid().optional(), playback: agentPlaybackSchema.optional(),
  screen: z.string().max(120).optional(),observation:screenObservationSchema.optional(), cameraFrame: cameraFrameSchema.optional(),
  /** En Acompañarme: lo que la persona pidió hacer en la otra app, para que tu personaje sepa qué guía. */
  companionGoal:companionGoalSchema.optional(),
  screenUnavailable:z.enum(SCREEN_UNAVAILABLE).optional(),
  /** Solo diagnóstico (trazas): el código técnico del celular, nunca texto de la pantalla. */
  screenDetail:z.string().regex(/^[a-z_]{1,40}$/).optional(),
  clientCapabilities:z.object({notebookViews:z.literal(1).optional(),screenHints:z.literal(1).optional(),camera:z.literal(1).optional(),
    /** La app trae Mi prueba física: el avatar puede abrirla. */ therapy:z.literal(1).optional(),
    /** Este celular puede encender Acompañarme cuando el avatar lo pide (Android con el acompañante). */ companionStart:z.literal(1).optional(),
    /** Y ya tiene el permiso de mostrarse sobre otras apps: se enciende sin pasar por Ajustes. */ companionReady:z.literal(1).optional(),
    /** Acompañando: el celular puede abrir la app que la persona nombró (abrir_app). */ appLaunch:z.literal(1).optional()}).strict().optional() }).strict()
  .refine(value=>!value.observation||value.surface==='companion'&&value.clientCapabilities?.screenHints===1)
  .refine(value=>!value.cameraFrame||value.surface==='app'&&value.screen===CAMERA_SCREEN&&!value.observation&&value.clientCapabilities?.camera===1,
    { path: ['cameraFrame'], message: 'Envía la foto desde MundoAzul con la cámara habilitada, sin observación de pantalla.' })
  .refine(value=>!value.companionGoal||value.surface==='companion')
  .refine(value=>value.clientCapabilities?.appLaunch!==1||value.surface==='companion')
  .refine(value=>!value.screenUnavailable&&!value.screenDetail||value.surface==='companion'&&!value.observation&&Boolean(value.screenUnavailable))
  .refine(value=>value.trigger?value.text===''&&value.surface==='companion'&&Boolean(value.companionGoal):value.text.length>0);
export type AgentTurnRequest = z.infer<typeof agentTurnRequestSchema>;
