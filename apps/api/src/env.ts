import { z } from 'zod';
import { vozEnv } from './voz/voz.config.js';

const optionalProviderKey = z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3100),
    DATABASE_URL: z.string().min(1),
    /** Conexiones máximas al Postgres (cada réplica de la API). */
    DB_POOL_MAX: z.coerce.number().int().min(2).max(50).default(10),
    /** Mínimo 32 caracteres aleatorios: `openssl rand -base64 32`. */
    BETTER_AUTH_SECRET: z.string().min(32),
    /** URL pública de la API, p. ej. https://api.mundoazul.pe */
    BETTER_AUTH_URL: z.url(),
    /** Esquema de la app de Expo (app.json → expo.scheme). */
    APP_SCHEME: z.string().default('mundoazul'),
    /** Orígenes extra separados por coma (Expo web en desarrollo). */
    EXTRA_TRUSTED_ORIGINS: z.string().default(''),
    /** disabled rechaza el envío; consola solo en desarrollo; meta usa WhatsApp Cloud API. */
    OTP_DELIVERY: z.enum(['disabled', 'consola', 'meta']).default('consola'),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    WHATSAPP_ACCESS_TOKEN: z.string().optional(),
    WHATSAPP_OTP_TEMPLATE: z.string().default('codigo_mundoazul'),
    WHATSAPP_GRAPH_VERSION: z.string().default('v23.0'),
    /** IA para el avatar desde fotos: Anthropic (Haiku 5.5) o Google (Gemini) según la clave que haya. */
    ANTHROPIC_API_KEY: optionalProviderKey,
    GOOGLE_GENERATIVE_AI_API_KEY: optionalProviderKey,
    AVATAR_AI_PROVIDER: z.enum(['anthropic', 'google']).optional(),
    AVATAR_AI_MODEL: z.string().min(1).optional(),
    /** Voz de tu personaje (Fish Audio). Sin clave, la app usa la voz del celular. */
    FISH_AUDIO_API_KEY: optionalProviderKey,
    /** Transcripción de turnos activados; nunca se incluye en el cliente. */
    GROQ_API_KEY: optionalProviderKey,
    OPENAI_API_KEY: optionalProviderKey,
    TOGETHER_API_KEY: optionalProviderKey,
    /** Enable only after additive agent migrations; deployment remains a separate action. */
    AGENT_RUNTIME_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
    PERSONALIZATION_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
    OPS_PUBLIC_URL: z.preprocess(value => value === '' ? undefined : value, z.url().optional()),
    /** «Continuar con Google» (cliente OAuth web). Van juntos; sin ellos la app no ofrece el botón. */
    GOOGLE_CLIENT_ID: optionalProviderKey,
    GOOGLE_CLIENT_SECRET: optionalProviderKey,
    /** Ruta al JSON de la cuenta de servicio de Firebase (solo enviar mensajes). Sin ella no hay avisos con la app cerrada. */
    FCM_SERVICE_ACCOUNT_FILE: optionalProviderKey,
    ...vozEnv,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.OTP_DELIVERY === 'consola') {
      ctx.addIssue({ code: 'custom', path: ['OTP_DELIVERY'], message: 'En producción el código no puede ir a la consola.' });
    }
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['GOOGLE_CLIENT_SECRET'], message: 'Google necesita GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET juntos.' });
    }
    if (env.OTP_DELIVERY === 'meta' && (!env.WHATSAPP_PHONE_NUMBER_ID || !env.WHATSAPP_ACCESS_TOKEN)) {
      ctx.addIssue({
        code: 'custom',
        path: ['WHATSAPP_ACCESS_TOKEN'],
        message: 'OTP_DELIVERY=meta necesita WHATSAPP_PHONE_NUMBER_ID y WHATSAPP_ACCESS_TOKEN.',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Las credenciales de Google, solo si están completas. */
export function googleSignIn(env: Env): { clientId: string; clientSecret: string } | null {
  return env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Variables de entorno inválidas:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
