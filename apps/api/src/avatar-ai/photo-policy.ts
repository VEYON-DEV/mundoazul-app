import { type AvatarConfig, normalizeAvatar } from '@mundoazul/shared';
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

/** Observaciones antes de elegir piezas; no contiene identidad ni datos de la foto. */
export const photoEvidenceSchema = z.object({
  personVisible: z.boolean().describe('Hay una sola cara de persona claramente visible en la foto de cara'),
  hairLength: z.enum(['calvo', 'rapado', 'corto', 'hasta-orejas', 'hasta-hombros', 'largo', 'no-se-distingue'])
    .describe('Longitud visible real: flequillo sobre la frente no equivale a cabello largo; largo exige pelo por debajo de los hombros'),
  facialHair: z.enum(['ninguno', 'barba-de-dias', 'bigote', 'barba-visible', 'patillas', 'no-se-distingue'])
    .describe('Vello claramente visible. barba-de-dias exige pelos cortos visibles; no una sombra de iluminación. Sombra de luz, cuello de ropa o cabello detrás de la cara no cuentan como barba. Ante duda: no-se-distingue'),
  glassesVisible: z.boolean().describe('true solo si se ven lentes sobre la cara'),
});
type Evidence = z.infer<typeof photoEvidenceSchema>;
const SHORT: readonly AvatarConfig['hairStyle'][] = ['corto', 'raya-lado', 'peinado-atras', 'tupe', 'flequillo', 'ondulado', 'rizado', 'afro', 'entradas', 'calvicie'];
const TIED: readonly AvatarConfig['hairStyle'][] = ['mono', 'recogido', 'cola', 'trenza'];

/** Resuelve contradicciones del catálogo sin adivinar género ni alterar avatars guardados. */
export function applyPhotoEvidence(input: unknown, evidence: Evidence): AvatarConfig {
  if (!evidence.personVisible) throw new BadRequestException({code:'no_face',message:'No pude distinguir una sola cara. Prueba otra foto de frente y con buena luz.'});
  const avatar = normalizeAvatar(input);
  const keepOr = (allowed: readonly AvatarConfig['hairStyle'][], fallback: AvatarConfig['hairStyle']) =>
    allowed.includes(avatar.hairStyle) ? avatar.hairStyle : fallback;
  switch (evidence.hairLength) {
    case 'calvo': avatar.hairStyle = 'calvo'; break;
    case 'rapado': avatar.hairStyle = 'rapado'; break;
    case 'corto': avatar.hairStyle = keepOr(SHORT, 'corto'); break;
    case 'hasta-orejas': avatar.hairStyle = keepOr([...SHORT, 'media-melena', 'permanente'], 'media-melena'); break;
    case 'hasta-hombros': avatar.hairStyle = keepOr(['media-melena', 'melena', ...TIED], 'melena'); break;
    case 'largo': avatar.hairStyle = keepOr(['melena-larga', ...TIED], 'melena-larga'); break;
    case 'no-se-distingue': avatar.hairStyle = keepOr(SHORT, 'corto'); break;
  }
  switch (evidence.facialHair) {
    case 'ninguno': case 'no-se-distingue': avatar.facialHair = 'ninguno'; break;
    case 'barba-de-dias': avatar.facialHair = 'sombra'; break;
    case 'bigote': if (!['bigote', 'bigote-grueso'].includes(avatar.facialHair)) avatar.facialHair = 'bigote'; break;
    case 'patillas': avatar.facialHair = 'patillas'; break;
    case 'barba-visible':
      if (!['barba-corta', 'barba-completa', 'chivo', 'candado'].includes(avatar.facialHair)) avatar.facialHair = 'barba-corta';
      break;
  }
  if (!evidence.glassesVisible) avatar.glasses = 'ninguno';
  else if (avatar.glasses === 'ninguno') avatar.glasses = 'finos';
  avatar.hand = 'ninguno'; // El bastón siempre requiere confirmación aparte.
  return avatar;
}
