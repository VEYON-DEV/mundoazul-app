import { type AvatarConfig, LEVEL_FIELDS, SHAPE_FIELDS } from '@mundoazul/shared';
import { BadRequestException, Inject, Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { generateText, Output } from 'ai';
import { AiModels } from '../ai/models.js';
import { PerUserLimit } from '../common/per-user-limit.js';
import { z } from 'zod';
import { applyPhotoEvidence, photoEvidenceSchema } from './photo-policy.js';
import { AGENT_COMPONENTS, type AgentRuntimeComponents } from '../agent-runtime/composition.js';
import { runStructuredRole } from '../agent-runtime/providers/structured-work.js';
import { LanguageImage } from '../agent-runtime/engine/model.js';

/*
 * Avatar desde 1 o 2 fotos (la cara y, si quiere, el cuerpo entero). La IA no
 * copia la cara: elige piezas, tonos y medidas del catálogo.
 * Las fotos solo viven en memoria durante la llamada; nunca se escriben a disco
 * ni a los registros. Proveedor: Claude Haiku 5.5 si hay clave de Anthropic; si
 * no, Gemini (mientras tanto, para probar en desarrollo).
 */

export interface PhotoInput {
  data: string; // base64
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp';
  /** "cara": de frente y de cerca; "cuerpo": cuerpo entero (para la ropa). */
  kind?: 'cara' | 'cuerpo' | undefined;
}

const hexField = (what: string) => z.string().describe(`${what}. Color hexadecimal #RRGGBB.`);
const levelField = (key: keyof typeof LEVEL_FIELDS, what: string) => {
  const spec = LEVEL_FIELDS[key];
  const scale = spec.labels.map((label, i) => `${spec.min + i} = ${label}`).join(', ');
  return z.number().describe(`${what}. Entero de ${spec.min} a ${spec.max} (${scale}).`);
};
const enumField = <K extends keyof typeof SHAPE_FIELDS>(key: K, what: string) => {
  const ids = Object.keys(SHAPE_FIELDS[key]) as [keyof (typeof SHAPE_FIELDS)[K] & string, ...(keyof (typeof SHAPE_FIELDS)[K] & string)[]];
  const aliases = Object.entries(SHAPE_FIELDS[key]).map(([id, label]) => `${id} = ${label}`).join('; ');
  return z.enum(ids).describe(`${what}. Catálogo: ${aliases}. Devuelve el alias de la izquierda.`);
};

/*
 * Lo que la IA devuelve. Es más flexible que el avatar guardado (los niveles
 * pueden venir fuera de rango y los colores en minúsculas): normalizeAvatar lo
 * deja todo dentro del catálogo.
 */
const proposalSchema = z.object({
  observations: photoEvidenceSchema,
  skin: hexField('Tono de piel de las mejillas y la frente, corrigiendo la luz de la foto'),
  faceShape: enumField('faceShape', 'Forma de la cara'),
  faceWidth: levelField('faceWidth', 'Ancho de la cara comparado con una cara promedio'),
  faceLength: levelField('faceLength', 'Largo de la cara comparado con una cara promedio'),
  wrinkles: levelField('wrinkles', 'Arrugas visibles'),
  eyeBags: enumField('eyeBags', 'Ojeras o bolsas bajo los ojos'),
  cheeks: enumField('cheeks', 'Mejillas sonrosadas'),
  mark: enumField('mark', 'Lunar o pecas visibles en la cara'),
  earSize: levelField('earSize', 'Tamaño de las orejas'),
  eyes: enumField('eyes', 'Forma de los ojos ("serenos" = párpado que cae sobre el ojo, "caidos" = rabillo hacia abajo)'),
  eyeColor: hexField('Color del iris; si no se distingue, café oscuro #4A2C1A'),
  eyeSize: levelField('eyeSize', 'Tamaño de los ojos respecto a la cara'),
  eyeSpacing: levelField('eyeSpacing', 'Distancia entre los ojos'),
  eyeHeight: levelField('eyeHeight', 'Altura de los ojos en la cara'),
  lashes: enumField('lashes', 'Pestañas marcadas o maquilladas'),
  brows: enumField('brows', 'Forma de las cejas'),
  browThickness: levelField('browThickness', 'Grosor de las cejas'),
  browColor: hexField('Color de las cejas (pueden ser más oscuras que el cabello)'),
  glasses: enumField('glasses', 'Lentes'),
  glassesColor: hexField('Color del marco de los lentes'),
  nose: enumField('nose', 'Forma de la nariz'),
  noseSize: levelField('noseSize', 'Tamaño de la nariz'),
  noseWidth: levelField('noseWidth', 'Ancho de la nariz'),
  mouth: enumField('mouth', 'Gesto de la boca en la foto'),
  mouthWidth: levelField('mouthWidth', 'Ancho de la boca'),
  lips: levelField('lips', 'Grosor de los labios'),
  lipstick: enumField('lipstick', 'Labial, si lleva'),
  hairStyle: enumField('hairStyle', 'Peinado'),
  hairColor: hexField('Color principal del cabello (blanco, gris, teñido o natural)'),
  hairGray: levelField('hairGray', 'Cuántas canas se mezclan con ese color'),
  facialHair: enumField('facialHair', 'Barba o bigote'),
  beardColor: hexField('Color de la barba o bigote (si no tiene, el mismo del cabello)'),
  build: levelField('build', 'Contextura del cuerpo'),
  height: levelField('height', 'Estatura aparente'),
  belly: levelField('belly', 'Barriga'),
  top: enumField('top', 'Prenda de arriba (en Perú "polo" es la camiseta)'),
  pattern: enumField('pattern', 'Estampado de la prenda de arriba'),
  topColor: hexField('Color principal de la prenda de arriba'),
  topColor2: hexField('Segundo color: estampado, cuello o lo que se ve debajo'),
  bottom: enumField('bottom', 'Prenda de abajo'),
  bottomColor: hexField('Color de la prenda de abajo'),
  shoes: enumField('shoes', 'Zapatos'),
  shoesColor: hexField('Color de los zapatos'),
  hat: enumField('hat', 'Algo en la cabeza'),
  neck: enumField('neck', 'Algo en el cuello'),
  ears: enumField('ears', 'Aretes'),
  wrist: enumField('wrist', 'Reloj o pulsera'),
  accentColor: hexField('Color del sombrero, bufanda, chal o cartera, si hay'),
  bastonVisible: z.boolean().describe('true solo si en la foto se ve claramente que la persona usa bastón'),
});

const SYSTEM = `Eres el ilustrador de MundoAzul, una app en Perú.
Recibes la foto de la cara de una persona y, a veces, otra de cuerpo entero. Con eso armas su personaje
de bloques (estilo Mii) para que se parezca lo más posible a ella: la persona debe reconocerse.

Cómo trabajar:
- Primero registra observations, después elige las piezas que concuerden con lo observado.
- La foto marcada CARA manda para rostro, cabello, barba y lentes. La foto CUERPO sirve para ropa, accesorios y proporciones corporales visibles; no sustituye los rasgos de la cara.
- No envejezcas a la persona por el público de la app. Sin arrugas visibles: wrinkles=0. No añadas canas, lentes o barba por defecto.
- Comprueba los extremos del cabello respecto de orejas y hombros. Un flequillo que cae sobre la frente no es melena.
  Si se ve corto a los lados/nuca y largo solo encima, usa corto, flequillo o raya-lado. Melena exige longitud visible a los lados o detrás.
- No confundas una sombra bajo la mandíbula o el cuello oscuro de una camiseta con vello facial.
  Sin pelos claramente visibles: facialHair=ninguno; si no se distingue: observations.facialHair=no-se-distingue.
  observations.facialHair=barba-de-dias exige vello corto claramente visible, nunca solo una zona oscura por iluminación.
- Mira con calma rasgo por rasgo: tono de piel, forma y medidas de la cara, ojos, cejas, nariz, boca,
  orejas, arrugas, cabello y canas, barba, lentes, y después la ropa y los accesorios.
- Los colores van en #RRGGBB. Corrige la luz de la foto (luz amarilla o azul, sombras) para dar el tono real.
  Referencias de piel: muy clara #F8DDCB, clara #F2CDB0, trigueña clara #E8B48F, trigueña #D9A07A,
  canela #C68A62, morena clara #A86F4C, morena #8D5A3B, muy morena #6B4229.
  Referencias de cabello: blanco #F1F2F4, canoso #DADDE2, gris #A3A7AE, castaño #6B4228, negro #2B2321.
- Las medidas son niveles enteros donde 0 es lo normal. Usa valores distintos de 0 solo cuando el rasgo se note.
- Si algo no se ve (por ejemplo los zapatos), elige lo más común y sobrio (zapatos "mocasines", color #7A5136).
- Elige SOLO valores del catálogo en los campos con opciones.
- No deduzcas edad, salud, origen ni nada sensible, y no describas a la persona: solo eliges piezas.
- Si no hay una sola cara visible, marca observations.personVisible=false; la app pedirá otra foto en vez de guardar un personaje inventado.
- "bastonVisible" es true solo si se ve claramente un bastón. Nunca pongas el bastón tú: la app le preguntará a la persona.`;

@Injectable()
export class AvatarAiService {
  /** Máximo 10 intentos por hora por persona: protege el costo. */
  private readonly limit = new PerUserLimit(10, 3_600_000, 'Ya probaste varias veces. Inténtalo en un rato o arma tu personaje a mano.');

  constructor(@Inject(AiModels) private readonly ai: AiModels,
    @Optional() @Inject(AGENT_COMPONENTS) private readonly agent?: AgentRuntimeComponents) {}

  async propose(userId: string, photos: PhotoInput[], sessionId?: string, signal: AbortSignal = new AbortController().signal): Promise<{ proposal: AvatarConfig; seesCane: boolean }> {
    if (!photos.some((p, i) => p.kind === 'cara' || (i === 0 && !p.kind))) {
      throw new BadRequestException('Primero agrega una foto de tu cara. La de cuerpo entero es opcional.');
    }
    if ((!this.agent || !sessionId) && this.ai.providers.length === 0) {
      throw new ServiceUnavailableException('Armar el personaje con fotos todavía no está disponible. Puedes armarlo a mano.');
    }
    this.limit.hit(userId);
    if (this.agent && sessionId) {
      try {
        const output = await runStructuredRole(this.agent, { userId, sessionId }, 'avatar', SYSTEM,
          photos.map((photo, index) => ({ role: 'user' as const,
            content: photo.kind === 'cuerpo' ? 'Foto de cuerpo: observa ropa y proporciones visibles.' : photo.kind === 'cara' || index === 0
              ? 'Foto de cara: observa rostro, cabello, barba y lentes.' : 'Foto de apoyo.', image: new LanguageImage(photo.mediaType, Buffer.from(photo.data, 'base64')) })),
          proposalSchema, signal);
        const { bastonVisible, observations, ...pieces } = output;
        return { proposal: applyPhotoEvidence({ v: 3, ...pieces }, observations), seesCane: bastonVisible };
      } catch (error) {
        if (error instanceof BadRequestException) throw error;
        throw new ServiceUnavailableException('No pude mirar bien tus fotos. Prueba con otra foto o arma tu personaje a mano.');
      }
    }
    const result = await this.ai.withFallback('avatar desde fotos', (model, provider) =>
      generateText({
        model,
        system: SYSTEM,
        output: Output.object({ schema: proposalSchema, name: 'avatar_mundoazul' }),
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Arma el personaje de esta persona para que se reconozca.' },
              ...photos.flatMap((p, i) => [
                { type: 'text' as const, text: p.kind === 'cuerpo' ? 'CUERPO: usa esta foto para ropa, accesorios y proporciones visibles, no para sustituir los rasgos de la cara.' : p.kind === 'cara' || i === 0 ? 'CARA: usa esta foto para rostro, cabello, barba y lentes.' : 'Otra foto de apoyo:' },
                { type: 'file' as const, data: Buffer.from(p.data, 'base64'), mediaType: p.mediaType },
              ]),
            ],
          },
        ],
        maxOutputTokens: 1800,
        // Haiku 5.5 no acepta una temperatura distinta de la de fábrica (responde 400).
        ...(provider === 'google' ? { temperature: 0.2 } : {}),
        abortSignal: AbortSignal.any([signal, AbortSignal.timeout(40_000)]),
      }),
    );
    if (!result) throw new ServiceUnavailableException('No pude mirar bien tus fotos. Prueba con otra foto o arma tu personaje a mano.');
    const { bastonVisible, observations, ...pieces } = result.output;
    return { proposal: applyPhotoEvidence({ v: 3, ...pieces }, observations), seesCane: bastonVisible };
  }
}
