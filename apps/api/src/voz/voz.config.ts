import { resolve } from 'node:path';
import type { Provider } from '@nestjs/common';
import { z } from 'zod';
import type { Env } from '../env.js';
import { ENV } from '../tokens.js';
import { fishAudio, fishAudioStream } from './fish-audio.js';
import { TtsService } from './tts.service.js';

const configuredVoice = (fallback: string) => z.preprocess(
  (value) => value === '' ? undefined : value,
  z.string().regex(/^[a-f0-9]{32}$/).default(fallback),
);

/*
 * Variables de la voz. env.ts las suma a su esquema (`...vozEnv`) para validar
 * todo el entorno en un solo lugar.
 */
export const vozEnv = {
  /** Modelo de Fish Audio. */
  FISH_AUDIO_MODEL: z.string().min(1).default('s2.1-pro'),
  /** Voz de Fish Audio. Por defecto Flavio · Perú, elección del usuario del 2026-10-23. */
  FISH_AUDIO_VOICE_ID: configuredVoice('0730c38ccc12493baf7e3946cc29a20d'),
  /** Perfiles peruanos elegidos por el usuario: Flavio y Camila. */
  FISH_AUDIO_VOICE_ID_MALE: configuredVoice('0730c38ccc12493baf7e3946cc29a20d'),
  FISH_AUDIO_VOICE_ID_FEMALE: configuredVoice('817f419490044c9084b1e8638a6a7084'),
  /** Carpeta del caché de audios (relativa a donde corre la API). */
  VOZ_CACHE_DIR: z.string().min(1).default('.cache/voz'),
  /** Tope del caché de audios en MB. */
  VOZ_CACHE_MAX_MB: z.coerce.number().int().min(10).max(20_000).default(300),
};

/** Lee la voz del entorno (con valores por defecto aunque env.ts todavía no la sume). */
export function ttsServiceFromEnv(env: Env): TtsService {
  const voz = z.object(vozEnv).parse(env);
  const apiKey = env.FISH_AUDIO_API_KEY;
  return new TtsService(
    {
      model: voz.FISH_AUDIO_MODEL,
      voiceId: voz.FISH_AUDIO_VOICE_ID,
      voices: { masculina: voz.FISH_AUDIO_VOICE_ID_MALE, femenina: voz.FISH_AUDIO_VOICE_ID_FEMALE },
      cacheDir: resolve(voz.VOZ_CACHE_DIR),
      cacheMaxBytes: voz.VOZ_CACHE_MAX_MB * 1024 * 1024,
    },
    apiKey ? fishAudio({ apiKey, model: voz.FISH_AUDIO_MODEL, voiceId: voz.FISH_AUDIO_VOICE_ID }) : null,
    apiKey ? fishAudioStream({ apiKey, model: voz.FISH_AUDIO_MODEL, voiceId: voz.FISH_AUDIO_VOICE_ID }) : null,
  );
}

/** Proveedor para AppModule: `providers: [..., ttsProvider]`. */
export const ttsProvider: Provider = { provide: TtsService, inject: [ENV], useFactory: ttsServiceFromEnv };
