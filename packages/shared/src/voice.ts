import { z } from 'zod';

/** Preferencia de sonido elegida por la persona, independiente de sus fotos. */
export const voicePersonaSchema = z.enum(['predeterminada', 'masculina', 'femenina']);
export type VoicePersona = z.infer<typeof voicePersonaSchema>;
export const VOICE_PERSONAS: Record<VoicePersona, string> = {
  predeterminada: 'Voz actual', masculina: 'Masculina', femenina: 'Femenina',
};

/** Solo se aceptan perfiles publicados; nunca IDs arbitrarios del proveedor. */
export const speechRequestSchema = z.object({
  text: z.string().trim().min(1).max(400),
  voice: voicePersonaSchema.default('predeterminada'),
}).strict();
