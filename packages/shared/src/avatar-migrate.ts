import { COLOR_FIELDS,SKIN,EYE,HAIR,FRAME,CLOTH,LEVELS,HEX_RE,type Swatch } from './avatar-catalog.js';
import { avatarConfigSchema,avatarConfigV3Schema,LEGACY_DEFAULT_AVATAR,legacyAvatarColors,ACCENT_SLOTS,type AvatarConfig,type AvatarConfigV3 } from './avatar-schema.js';
import { lightness,shadeHex } from './avatar-colors.js';

/* ---------- Migración desde versiones anteriores ---------- */

const V1_SKIN: Record<string, keyof typeof SKIN> = {
  'piel-1': 'piel-1',
  'piel-2': 'piel-2',
  'piel-3': 'piel-4',
  'piel-4': 'piel-5',
  'piel-5': 'piel-6',
  'piel-6': 'piel-8',
  'piel-7': 'piel-9',
  'piel-8': 'piel-11',
};

function fromV1(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw, v: 2 };
  if (typeof raw.skin === 'string') out.skin = V1_SKIN[raw.skin] ?? raw.skin;
  switch (raw.accessory) {
    case 'sombrero':
      out.hat = 'sombrero-paja';
      break;
    case 'gorra':
      out.hat = 'gorra';
      break;
    case 'bufanda':
      out.neck = 'bufanda';
      break;
    case 'collar':
      out.neck = 'collar';
      break;
  }
  delete out.accessory;
  return out;
}

const hexOf = (table: Record<string, Swatch>, id: unknown) => (typeof id === 'string' ? table[id]?.hex : undefined);

function fromV2(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw, v: 3 };
  out.skin = hexOf(SKIN, raw.skin);
  out.eyeColor = hexOf(EYE, raw.eyeColor);
  out.hairColor = hexOf(HAIR, raw.hairColor);
  out.glassesColor = hexOf(FRAME, raw.glassesColor);
  for (const k of ['topColor', 'topColor2', 'bottomColor', 'shoesColor', 'accentColor']) out[k] = hexOf(CLOTH, raw[k]);
  const hair = typeof out.hairColor === 'string' ? out.hairColor : LEGACY_DEFAULT_AVATAR.hairColor;
  out.beardColor = hair;
  out.browColor = lightness(hair) > 0.75 ? shadeHex(hair, 0.72) : shadeHex(hair, 0.9);

  if (raw.faceShape === 'alargada') Object.assign(out, { faceShape: 'ovalada', faceLength: 1 });
  if (raw.faceShape === 'ancha') Object.assign(out, { faceShape: 'redonda', faceWidth: 1 });
  if (raw.eyes === 'grandes') Object.assign(out, { eyes: 'redondos', eyeSize: 1 });
  const brows: Record<string, [string, number]> = { finas: ['rectas', -1], gruesas: ['rectas', 1], pobladas: ['rectas', 2], arqueadas: ['arqueadas', 0] };
  const b = brows[String(raw.brows)];
  if (b) Object.assign(out, { brows: b[0], browThickness: b[1] });
  const nose: Record<string, [string, number, number]> = {
    pequena: ['recta', -1, 0],
    mediana: ['recta', 0, 0],
    grande: ['recta', 1, 0],
    ancha: ['redonda', 0, 1],
  };
  const n = nose[String(raw.nose)];
  if (n) Object.assign(out, { nose: n[0], noseSize: n[1], noseWidth: n[2] });
  out.wrinkles = { no: 0, suaves: 1, marcadas: 2 }[String(raw.lines)] ?? 1;
  out.build = { delgada: -1, media: 0, robusta: 1 }[String(raw.build)] ?? 0;
  out.height = { baja: -1, media: 0, alta: 1 }[String(raw.height)] ?? 0;
  delete out.lines;
  return out;
}

const COLOR_KEYS = new Set<string>(Object.keys(COLOR_FIELDS));

/**
 * Lee un avatar guardado (o propuesto por la IA), migra las versiones 1 y 2 y,
 * en vez de rechazarlo entero, arregla campo por campo: las medidas fuera de
 * rango se acercan al límite y lo que no calza vuelve al valor por defecto.
 */
function normalizeLegacy(input: unknown): AvatarConfigV3 {
  let raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  if (raw.v === 1) raw = fromV1(raw);
  if (raw.v === 2) raw = fromV2(raw);
  const parsed = avatarConfigV3Schema.safeParse(raw);
  if (parsed.success) return parsed.data;

  const out: Record<string, unknown> = { ...LEGACY_DEFAULT_AVATAR };
  for (const [key, field] of Object.entries(avatarConfigV3Schema.shape)) {
    if (key === 'v') continue;
    const value = raw[key];
    if (key in LEVELS) {
      const spec = LEVELS[key as keyof typeof LEVELS];
      const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
      if (Number.isFinite(num)) out[key] = Math.max(spec.min, Math.min(spec.max, Math.round(num)));
    } else if (COLOR_KEYS.has(key)) {
      const up = typeof value === 'string' ? value.trim().toUpperCase() : '';
      if (HEX_RE.test(up)) out[key] = up;
    } else if (field.safeParse(value).success) {
      out[key] = value;
    }
  }
  return out as AvatarConfigV3;
}

/** v1-v3 are normalized first, then every old shared/fixed color is split without changing its appearance. */
export function normalizeAvatar(input:unknown):AvatarConfig{
  const raw=input&&typeof input==='object'?input as Record<string,unknown>:{};
  const legacy=normalizeLegacy(raw);
  const out:AvatarConfig={...legacy,v:4,...legacyAvatarColors(legacy)};
  if(raw.v===4)for(const key of ACCENT_SLOTS){
    const color=typeof raw[key]==='string'?(raw[key] as string).trim().toUpperCase():'';
    if(HEX_RE.test(color))out[key]=color;
  }
  return avatarConfigSchema.parse(out);
}
/** Old clients see the currently visible accent; their unchanged writes cannot collapse independent v4 slots. */
export function toLegacyV3(config:AvatarConfig):AvatarConfigV3{
  const accentColor=config.hat!=='ninguno'?config.hatColor:config.neck!=='ninguno'?config.neckColor:
    config.hand!=='ninguno'?config.handColor:config.hairTieColor;
  return avatarConfigV3Schema.parse({...config,v:3,accentColor});
}
export function mergeLegacyWrite(base:AvatarConfig,input:unknown):AvatarConfig{
  const legacy=normalizeLegacy(input),projection=toLegacyV3(base);
  const next:AvatarConfig={...base,...legacy,v:4,accentColor:legacy.accentColor===projection.accentColor?base.accentColor:legacy.accentColor};
  if(legacy.accentColor!==projection.accentColor){
    for(const key of ['hatColor','neckColor','handColor','hairTieColor','topTrimColor','bottomTrimColor'] as const)
      if(base[key]===projection.accentColor)next[key]=legacy.accentColor;
  }
  if(legacy.topColor2!==projection.topColor2){
    if(base.hatColor2===projection.topColor2)next.hatColor2=legacy.topColor2;
    if(base.bottomColor2===projection.topColor2)next.bottomColor2=legacy.topColor2;
  }
  const defaults=legacyAvatarColors(legacy);
  for(const [piece,color]of [['neck','neckColor'],['ears','earsColor'],['hand','handColor']] as const)
    if(legacy[piece]!==projection[piece])next[color]=defaults[color];
  return avatarConfigSchema.parse(next);
}
/** Preserves the renderer's pre-v4 random sequence; new material slots never move flowers or freckles. */
export function legacyAvatarSeed(config:AvatarConfig):number{
  const legacy=avatarConfigV3Schema.parse({...config,v:3});
  let seed=7;for(const c of JSON.stringify(legacy))seed=(seed*31+c.charCodeAt(0))%233280;
  return seed;
}
