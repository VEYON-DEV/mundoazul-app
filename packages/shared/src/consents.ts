import { z } from 'zod';

/*
 * Consentimientos separados y revocables (Ley 29733 y su reglamento DS 016-2024-JUS).
 * Cada aceptación guarda la versión del texto. Los textos son BORRADOR: deben
 * pasar por revisión legal antes del piloto.
 */

export const CONSENT_KINDS = ['datos', 'fotos'] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

export interface ConsentText {
  kind: ConsentKind;
  version: string;
  title: string;
  /** Texto corto que Pico lee en voz alta. */
  body: string;
  required: boolean;
}

export const CONSENTS: Record<ConsentKind, ConsentText> = {
  datos: {
    kind: 'datos',
    version: '2026-10-borrador-2',
    title: 'Tus datos',
    body:
      'Guardamos tu nombre y cómo es tu personaje para que puedas usar MundoAzul, y tu número de celular solo si decides guardarlo. ' +
      'Nadie más los ve sin tu permiso y puedes borrar tu cuenta cuando quieras.',
    required: true,
  },
  fotos: {
    kind: 'fotos',
    version: '2026-10-borrador-2',
    title: 'Tus fotos',
    body:
      'Si quieres, enviamos una foto de tu cara y, si eliges, otra de tu cuerpo a un servicio de inteligencia artificial autorizado para ajustar tu personaje. ' +
      'No las guardamos en tu cuenta. En tu celular se usan copias temporales que se limpian al terminar o cancelar; si la app se cierra antes, se intenta limpiarlas al volver a usar fotos. ' +
      'Guardamos un borrador de piezas recuperable durante siete días, sin fotos ni dibujos. Tu personaje cambia solo cuando tú lo guardas. ' +
      'Puedes revisar las piezas propuestas, detener el ajuste o armar tu personaje a mano. Este texto es un borrador pendiente de revisión antes del piloto.',
    required: false,
  },
};

export const consentDecisionSchema = z.object({
  kind: z.enum(CONSENT_KINDS),
  version: z.string().min(1).max(64),
  accepted: z.boolean(),
});

export type ConsentDecision = z.infer<typeof consentDecisionSchema>;
