import { DEFAULT_AVATAR,type AvatarConfig } from './avatar-schema.js';

export const AVATAR_NATURAL_COLORS={gold:'#D4AF37',pearl:'#FAFAF7',wood:'#6B4228',basket:'#A47A45'} as const;
type MaterialField='ears'|'neck'|'wrist'|'hand';
const SLOT={ears:'earsColor',neck:'neckColor',wrist:'wristColor',hand:'handColor'} as const;
const NATURAL:{[F in MaterialField]:Partial<Record<AvatarConfig[F],string>>}={
  ears:{perla:AVATAR_NATURAL_COLORS.pearl,oro:AVATAR_NATURAL_COLORS.gold,argollas:AVATAR_NATURAL_COLORS.gold},
  neck:{perlas:AVATAR_NATURAL_COLORS.pearl,collar:AVATAR_NATURAL_COLORS.gold},
  wrist:{reloj:AVATAR_NATURAL_COLORS.gold,pulsera:AVATAR_NATURAL_COLORS.gold,ambos:AVATAR_NATURAL_COLORS.gold},
  hand:{baston:AVATAR_NATURAL_COLORS.wood,canasta:AVATAR_NATURAL_COLORS.basket},
};
/** One material rule for the studio and photo proposals. An explicitly dyed previous material is preserved. */
export function wearAvatarPiece(config:AvatarConfig,field:keyof AvatarConfig,id:string|number):AvatarConfig{
  const next={...config,[field]:id} as AvatarConfig;
  if(!(field in NATURAL)||config[field]===id)return next;
  const material=field as MaterialField,slot=SLOT[material],palette=NATURAL[material] as Record<string,string>;
  const natural=palette[String(id)],before=palette[String(config[material])];
  const custom=before!==undefined&&config[slot]!==before;
  if(natural&&!custom)next[slot]=natural;
  else if(!natural&&before!==undefined&&!custom)next[slot]=DEFAULT_AVATAR[slot];
  return next;
}
