import { describe,expect,it } from 'vitest';
import { ACCENT_SLOTS,DEFAULT_AVATAR,avatarConfigSchema,avatarConfigV3Schema,mergeLegacyWrite,normalizeAvatar,toLegacyV3,legacyAvatarSeed,
  AVATAR_ALIASES,AVATAR_CATALOG_VERSION,catalogSheets,resolveAvatarAlias,SHAPE_FIELDS } from '../src/avatar.js';

describe('atomic avatar v4 with legacy preservation',()=>{
  it('migrates each previously coupled color and fixed accessory without a visual color jump',()=>{
    const old={...toLegacyV3(DEFAULT_AVATAR),hat:'chullo',neck:'perlas',hand:'baston',ears:'perla',accentColor:'#123456',topColor2:'#ABCDEF'};
    const migrated=normalizeAvatar(old);
    expect(migrated).toMatchObject({v:4,hatColor:'#123456',hatColor2:'#ABCDEF',neckColor:'#FAFAF7',handColor:'#6B4228',earsColor:'#FAFAF7',bottomColor2:'#ABCDEF'});
    expect(avatarConfigSchema.safeParse(migrated).success).toBe(true);
    expect(avatarConfigV3Schema.parse(toLegacyV3(migrated)).v).toBe(3);
  });
  it('preserves independent slots through normalize and an unchanged legacy save',()=>{
    const atomic={...DEFAULT_AVATAR,...Object.fromEntries(ACCENT_SLOTS.map((k,i)=>[k,`#${(0x102030+i).toString(16).toUpperCase()}`]))};
    expect(normalizeAvatar(atomic)).toEqual(atomic);
    expect(mergeLegacyWrite(atomic,{...toLegacyV3(atomic),mouth:'tranquila'})).toMatchObject({...atomic,mouth:'tranquila'});
  });
  it('keeps legacy geometry randomness stable through migration and all atomic color changes',()=>{
    const old={...toLegacyV3(DEFAULT_AVATAR),pattern:'flores' as const,mark:'pecas' as const};
    const migrated=normalizeAvatar(old);
    let expected=7;for(const c of JSON.stringify(old))expected=(expected*31+c.charCodeAt(0))%233280;
    expect(legacyAvatarSeed(migrated)).toBe(expected);
    for(const key of ACCENT_SLOTS)expect(legacyAvatarSeed({...migrated,[key]:'#A1B2C3'})).toBe(expected);
  });
  it('assigns stable unambiguous aliases to every published piece and at most12 cells per sheet',()=>{
    expect(AVATAR_CATALOG_VERSION).toBe('avatar-pieces-4.1');
    const aliases=Object.values(AVATAR_ALIASES).flatMap(x=>Object.keys(x));expect(new Set(aliases).size).toBe(aliases.length);
    for(const [field,values]of Object.entries(AVATAR_ALIASES)){
      expect(Object.values(values).sort()).toEqual(Object.keys(SHAPE_FIELDS[field as keyof typeof SHAPE_FIELDS]).sort());
      for(const [alias,id]of Object.entries(values))expect(resolveAvatarAlias(alias)).toEqual({field,id});
    }
    expect(resolveAvatarAlias('PE-999')).toBeNull();expect(catalogSheets().every(s=>s.cells.length>0&&s.cells.length<=12)).toBe(true);
  });
});
