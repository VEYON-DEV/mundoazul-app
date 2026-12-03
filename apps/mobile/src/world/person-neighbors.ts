import { type AvatarConfig, type AvatarConfigV3, CLOTH, EYE, FRAME, HAIR, LEGACY_DEFAULT_AVATAR, legacyAvatarColors, RAMPS, rampAt, SHAPE_FIELDS } from '@mundoazul/shared';
import { shade } from './blocks';

/*
 * Vecinos decorativos del mundo: piezas al azar del mismo catálogo. Cada vecino
 * sale igual en cada celular (mismo generador) y es un personaje v4 válido.
 */

const pick = <T>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
const keysOf = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];

/** Vecinos con piezas al azar del mismo catálogo; los mayores con canas y ropa sobria. */
export function neighborConfig(rand: () => number, senior: boolean): AvatarConfig {
  const S = SHAPE_FIELDS;
  const woman = rand() < 0.5;
  const lvl = (spread = 1) => Math.round((rand() * 2 - 1) * spread);
  const cloth = (ids: readonly (keyof typeof CLOTH)[]) => CLOTH[pick(rand, ids)].hex;
  const hair = senior
    ? pick(rand, [HAIR.blanco.hex, HAIR.canoso.hex, HAIR.gris.hex, HAIR['sal-pimienta'].hex, HAIR.violeta.hex, HAIR.caoba.hex])
    : rampAt(RAMPS.cabello, 0.55 + rand() * 0.45);
  const look: AvatarConfigV3 = {
    ...LEGACY_DEFAULT_AVATAR,
    skin: rampAt(RAMPS.piel, 0.1 + rand() * 0.8),
    faceShape: pick(rand, keysOf(S.faceShape)),
    faceWidth: lvl(),
    faceLength: lvl(),
    wrinkles: senior ? 1 + Math.floor(rand() * 3) : 0,
    eyeBags: senior && rand() < 0.4 ? 'si' : 'no',
    cheeks: rand() < 0.5 ? 'rubor' : 'no',
    mark: rand() < 0.15 ? 'lunar' : 'ninguno',
    earSize: lvl(),
    eyes: pick(rand, keysOf(S.eyes)),
    eyeColor: pick(rand, [EYE.negro.hex, EYE.cafe.hex, EYE.cafe.hex, EYE.miel.hex]),
    eyeSize: lvl(),
    eyeSpacing: lvl(),
    eyeHeight: 0,
    lashes: woman && rand() < 0.6 ? 'si' : 'no',
    brows: pick(rand, keysOf(S.brows)),
    browThickness: lvl(),
    browColor: shade(hair, 0.75).toUpperCase(),
    nose: pick(rand, keysOf(S.nose)),
    noseSize: lvl(),
    noseWidth: lvl(),
    mouth: pick(rand, ['sonrisa', 'sonrisa', 'amplia', 'tranquila', 'risa'] as const),
    mouthWidth: lvl(),
    lips: lvl(),
    lipstick: woman && rand() < 0.4 ? pick(rand, ['rosado', 'rojo', 'coral', 'vino'] as const) : 'no',
    hairStyle: woman
      ? pick(rand, ['permanente', 'mono', 'melena', 'media-melena', 'recogido', 'rizado', 'ondulado', 'cola', 'trenza', 'corto'] as const)
      : pick(rand, ['corto', 'raya-lado', 'peinado-atras', 'tupe', 'entradas', 'calvicie', 'rapado', 'calvo', 'ondulado'] as const),
    hairColor: hair,
    hairGray: senior ? Math.floor(rand() * 3) : 0,
    facialHair: woman ? 'ninguno' : pick(rand, ['ninguno', 'ninguno', 'sombra', 'bigote', 'bigote-grueso', 'barba-corta', 'candado', 'chivo'] as const),
    beardColor: hair,
    glasses: senior ? pick(rand, ['finos', 'gruesos', 'redondos', 'lectura', 'ninguno'] as const) : pick(rand, ['ninguno', 'ninguno', 'sol'] as const),
    glassesColor: FRAME[pick(rand, keysOf(FRAME))].hex,
    build: lvl(2),
    height: lvl(),
    belly: rand() < 0.3 ? 1 + Math.floor(rand() * 2) : 0,
    top: woman
      ? pick(rand, ['blusa', 'cardigan', 'chompa', 'chompa-v', 'vestido', 'poncho', 'casaca', 'mandil', 'camiseta'] as const)
      : pick(rand, ['camisa', 'guayabera', 'polo', 'camiseta', 'chompa', 'chompa-v', 'chaleco', 'saco', 'casaca', 'chaqueta'] as const),
    pattern: pick(rand, ['liso', 'liso', 'liso', 'rayas', 'cuadros', 'flores', 'andino'] as const),
    topColor: CLOTH[pick(rand, keysOf(CLOTH))].hex,
    topColor2: cloth(['crema', 'blanco', 'amarillo', 'rojo', 'turquesa']),
    bottom: woman ? pick(rand, ['falda', 'falda-larga', 'pollera', 'pantalon', 'jean'] as const) : pick(rand, ['pantalon', 'pantalon', 'jean', 'buzo'] as const),
    bottomColor: cloth(['marino', 'gris', 'beige', 'cafe', 'negro', 'oliva']),
    shoes: pick(rand, keysOf(S.shoes)),
    shoesColor: cloth(['cafe', 'negro', 'marino', 'blanco', 'vino']),
    hat:
      rand() < 0.25
        ? pick(rand, woman ? (['sombrero-paja', 'sombrero-andino', 'chullo', 'panuelo-cabeza'] as const) : (['sombrero-paja', 'sombrero-ala', 'gorra', 'boina', 'chullo'] as const))
        : 'ninguno',
    neck: rand() < 0.25 ? pick(rand, ['bufanda', 'chal', 'perlas', 'collar', 'panuelo'] as const) : 'ninguno',
    ears: woman && rand() < 0.6 ? pick(rand, ['perla', 'oro', 'argollas'] as const) : 'ninguno',
    wrist: rand() < 0.4 ? 'reloj' : 'ninguno',
    hand: 'ninguno',
    accentColor: CLOTH[pick(rand, keysOf(CLOTH))].hex,
  };
  // Un solo acento al azar, repartido como en v3 entre las ranuras de sus accesorios.
  return { ...look, v: 4, ...legacyAvatarColors(look) };
}
