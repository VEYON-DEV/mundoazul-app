import { z } from 'zod';
import { HEX_RE,SHAPES,LEVELS,SKIN,EYE,FRAME,HAIR,CLOTH } from './avatar-catalog.js';

/* ---------- Esquema ---------- */

type Keys<T> = [keyof T & string, ...(keyof T & string)[]];
const keys = <T extends object>(o: T) => Object.keys(o) as Keys<T>;
const hex = () => z.string().regex(HEX_RE);
const level = (k: keyof typeof LEVELS) => z.number().int().min(LEVELS[k].min).max(LEVELS[k].max);

export const avatarConfigV3Schema = z.object({
  v: z.literal(3),
  // Cara
  skin: hex(),
  faceShape: z.enum(keys(SHAPES.faceShape)),
  faceWidth: level('faceWidth'),
  faceLength: level('faceLength'),
  wrinkles: level('wrinkles'),
  eyeBags: z.enum(keys(SHAPES.eyeBags)),
  cheeks: z.enum(keys(SHAPES.cheeks)),
  mark: z.enum(keys(SHAPES.mark)),
  earSize: level('earSize'),
  // Ojos y cejas
  eyes: z.enum(keys(SHAPES.eyes)),
  eyeColor: hex(),
  eyeSize: level('eyeSize'),
  eyeSpacing: level('eyeSpacing'),
  eyeHeight: level('eyeHeight'),
  lashes: z.enum(keys(SHAPES.lashes)),
  brows: z.enum(keys(SHAPES.brows)),
  browThickness: level('browThickness'),
  browColor: hex(),
  glasses: z.enum(keys(SHAPES.glasses)),
  glassesColor: hex(),
  // Nariz y boca
  nose: z.enum(keys(SHAPES.nose)),
  noseSize: level('noseSize'),
  noseWidth: level('noseWidth'),
  mouth: z.enum(keys(SHAPES.mouth)),
  mouthWidth: level('mouthWidth'),
  lips: level('lips'),
  lipstick: z.enum(keys(SHAPES.lipstick)),
  // Cabello
  hairStyle: z.enum(keys(SHAPES.hairStyle)),
  hairColor: hex(),
  hairGray: level('hairGray'),
  facialHair: z.enum(keys(SHAPES.facialHair)),
  beardColor: hex(),
  // Cuerpo
  build: level('build'),
  height: level('height'),
  belly: level('belly'),
  // Ropa
  top: z.enum(keys(SHAPES.top)),
  pattern: z.enum(keys(SHAPES.pattern)),
  topColor: hex(),
  topColor2: hex(),
  bottom: z.enum(keys(SHAPES.bottom)),
  bottomColor: hex(),
  shoes: z.enum(keys(SHAPES.shoes)),
  shoesColor: hex(),
  // Accesorios
  hat: z.enum(keys(SHAPES.hat)),
  neck: z.enum(keys(SHAPES.neck)),
  ears: z.enum(keys(SHAPES.ears)),
  wrist: z.enum(keys(SHAPES.wrist)),
  hand: z.enum(keys(SHAPES.hand)),
  accentColor: hex(),
});

export type AvatarConfigV3 = z.infer<typeof avatarConfigV3Schema>;


export const LEGACY_DEFAULT_AVATAR: AvatarConfigV3 = {
  v: 3,
  skin: SKIN['piel-4'].hex,
  faceShape: 'redonda',
  faceWidth: 0,
  faceLength: 0,
  wrinkles: 1,
  eyeBags: 'no',
  cheeks: 'rubor',
  mark: 'ninguno',
  earSize: 0,
  eyes: 'sonrientes',
  eyeColor: EYE.cafe.hex,
  eyeSize: 0,
  eyeSpacing: 0,
  eyeHeight: 0,
  lashes: 'no',
  brows: 'arqueadas',
  browThickness: 0,
  browColor: '#A9ACB2',
  glasses: 'finos',
  glassesColor: FRAME.cafe.hex,
  nose: 'recta',
  noseSize: 0,
  noseWidth: 0,
  mouth: 'sonrisa',
  mouthWidth: 0,
  lips: 0,
  lipstick: 'no',
  hairStyle: 'rizado',
  hairColor: HAIR.canoso.hex,
  hairGray: 0,
  facialHair: 'ninguno',
  beardColor: HAIR.canoso.hex,
  build: 0,
  height: 0,
  belly: 0,
  top: 'cardigan',
  pattern: 'liso',
  topColor: CLOTH.azul.hex,
  topColor2: CLOTH.crema.hex,
  bottom: 'pantalon',
  bottomColor: CLOTH.marino.hex,
  shoes: 'mocasines',
  shoesColor: CLOTH.cafe.hex,
  hat: 'ninguno',
  neck: 'ninguno',
  ears: 'perla',
  wrist: 'reloj',
  hand: 'ninguno',
  accentColor: CLOTH.fucsia.hex,
};


/** Independently editable material slots. accentColor is retained only for old-client projection/seed parity. */
export const ACCENT_SLOTS = ["hatColor", "hatColor2", "neckColor", "earsColor", "wristColor", "handColor", "hairTieColor", "topTrimColor", "bottomTrimColor", "bottomColor2"] as const;
export type AccentSlot = typeof ACCENT_SLOTS[number];
export function legacyAvatarColors(c:AvatarConfigV3):Record<AccentSlot,string>{
  return {hatColor:c.accentColor,hatColor2:c.topColor2,
    neckColor:c.neck==='perlas'?'#FAFAF7':c.neck==='collar'?'#D4AF37':c.accentColor,
    earsColor:c.ears==='perla'?'#FAFAF7':'#D4AF37',wristColor:'#D4AF37',
    handColor:c.hand==='baston'?'#6B4228':c.hand==='canasta'?'#A47A45':c.accentColor,
    hairTieColor:c.accentColor,topTrimColor:c.accentColor,bottomTrimColor:c.accentColor,bottomColor2:c.topColor2};
}
export const avatarConfigSchema=avatarConfigV3Schema.extend({v:z.literal(4),
  hatColor:hex(),
  hatColor2:hex(),
  neckColor:hex(),
  earsColor:hex(),
  wristColor:hex(),
  handColor:hex(),
  hairTieColor:hex(),
  topTrimColor:hex(),
  bottomTrimColor:hex(),
  bottomColor2:hex(),
});
export type AvatarConfig=z.infer<typeof avatarConfigSchema>;
export type AvatarKey=Exclude<keyof AvatarConfig,'v'|'accentColor'>;
export const DEFAULT_AVATAR:AvatarConfig={...LEGACY_DEFAULT_AVATAR,v:4,...legacyAvatarColors(LEGACY_DEFAULT_AVATAR)};
