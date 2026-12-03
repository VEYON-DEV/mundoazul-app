import { describe, expect, it } from 'vitest';
import { createOtpDelivery } from '../src/auth/otp-delivery.js';
import { loadEnv } from '../src/env.js';

const base = {
  NODE_ENV: 'production', DATABASE_URL: 'postgres://test:test@db/test',
  BETTER_AUTH_SECRET: 'test-only-secret-of-at-least-32-characters',
  BETTER_AUTH_URL: 'https://apimundoazul.veyon.dev',
};

describe('configuración productiva sin proveedor de códigos', () => {
  it('leaves new modules off and accepts an empty optional Ops URL from Compose', () => {
    const env = loadEnv({ ...base, OTP_DELIVERY: 'disabled', OPS_PUBLIC_URL: '' });
    expect(env.AGENT_RUNTIME_ENABLED).toBe(false); expect(env.PERSONALIZATION_ENABLED).toBe(false);
    expect(env.OPS_PUBLIC_URL).toBeUndefined();
  });
  it('arranca sin proveedor y rechaza entregar códigos sin enviarlos ni registrarlos', async () => {
    const env = loadEnv({ ...base, OTP_DELIVERY: 'disabled' });
    const delivery = createOtpDelivery(env);
    await expect(delivery.send('+51987654321', '123456', 'whatsapp')).rejects.toMatchObject({ status: 'SERVICE_UNAVAILABLE' });
    await expect(delivery.send('+51987654321', '123456', 'sms')).rejects.toMatchObject({ status: 'SERVICE_UNAVAILABLE' });
  });

  it('sigue prohibiendo consola en producción y exige credenciales reales al activar Meta', () => {
    expect(() => loadEnv({ ...base, OTP_DELIVERY: 'consola' })).toThrow();
    expect(() => loadEnv({ ...base, OTP_DELIVERY: 'meta' })).toThrow();
  });

  it('trata las claves opcionales vacías del Compose como proveedores ausentes', () => {
    const env = loadEnv({ ...base, OTP_DELIVERY: 'disabled', ANTHROPIC_API_KEY: '', GOOGLE_GENERATIVE_AI_API_KEY: '', FISH_AUDIO_API_KEY: '' });
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.GOOGLE_GENERATIVE_AI_API_KEY).toBeUndefined();
    expect(env.FISH_AUDIO_API_KEY).toBeUndefined();
  });

  it('acepta los perfiles vacíos de Compose y rechaza un ID de voz inválido', () => {
    const env = loadEnv({ ...base, OTP_DELIVERY: 'disabled', FISH_AUDIO_VOICE_ID_MALE: '', FISH_AUDIO_VOICE_ID_FEMALE: '' });
    expect(env.FISH_AUDIO_VOICE_ID_MALE).toMatch(/^[a-f0-9]{32}$/);
    expect(env.FISH_AUDIO_VOICE_ID_FEMALE).not.toBe(env.FISH_AUDIO_VOICE_ID_MALE);
    expect(() => loadEnv({ ...base, OTP_DELIVERY: 'disabled', FISH_AUDIO_VOICE_ID_MALE: 'not-a-voice' })).toThrow();
  });
});
