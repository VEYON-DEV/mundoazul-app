import { z } from 'zod';

/** Primer saludo en Mi casa: abre la conversación de bienvenida con una pregunta que se puede saltar. */
export const HOME_GREETING = 'Hola, qué gusto tenerte aquí. Me gustaría conocerte un poco. ¿Cómo te gusta que te llame?';
export const homeArrivalOfferSchema=z.object({offer:z.object({id:z.uuid(),text:z.string().min(1).max(240),expiresAt:z.iso.datetime()}).strict().nullable()}).strict();
export const homeArrivalStartSchema=z.object({created:z.boolean()}).strict();
export const homeArrivalReceiptSchema=z.object({state:z.enum(['presented','spoken'])}).strict();
export type HomeArrivalOffer=NonNullable<z.infer<typeof homeArrivalOfferSchema>['offer']>;
