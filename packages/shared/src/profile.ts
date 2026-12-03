import { z } from 'zod';

export const profileUpdateSchema = z.object({
  /** Nombre completo o como figura en su DNI; solo lo ve la persona. */
  name: z.string().trim().min(1).max(80),
  /** Cómo quiere que Pico le llame ("Rosita", "don Carlos"). */
  nickname: z.string().trim().min(1).max(40),
});

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

/** Nombre que Better Auth exige al crear la cuenta, antes de que la persona diga el suyo. */
export const TEMP_NAME = 'Vecino de MundoAzul';

export interface ProfileResponse {
  name: string;
  nickname: string | null;
  phoneNumber: string | null;
  /** true mientras la cuenta vive solo en este celular (sin número guardado). */
  anonymous: boolean;
  /** true cuando ya dijo su nombre, aceptó lo obligatorio y guardó su avatar. */
  onboarded: boolean;
}

/**
 * Celulares del Perú: 9 dígitos que empiezan con 9. Devuelve el número en
 * formato E.164 (+51XXXXXXXXX) o null si no parece un celular peruano.
 */
export function normalizePeruMobile(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('51')) digits = digits.slice(2);
  if (digits.length !== 9 || !digits.startsWith('9')) return null;
  return `+51${digits}`;
}
