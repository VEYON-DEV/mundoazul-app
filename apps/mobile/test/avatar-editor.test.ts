import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { describe, expect, it } from 'vitest';
import { FAMILIES, familyOf, leafTab, TABS, visibleGroups, VOICE_TAB } from '../src/features/avatar/editor-tabs';

describe('catálogo del estudio del personaje', () => {
  it('conserva todos los campos personalizables y una categoría de voz independiente', () => {
    const fields = new Set(TABS.flatMap((t) => t.groups.map((g) => g.key)));
    // accentColor solo existe para clientes v3: cada pieza tiene su propia ranura.
    expect([...fields].sort()).toEqual(Object.keys(DEFAULT_AVATAR).filter((k) => k !== 'v' && k !== 'accentColor').sort());
    expect(TABS.find((t) => t.id === VOICE_TAB)?.groups).toEqual([]);
    expect(new Set(TABS.map((t) => t.id)).size).toBe(TABS.length);
  });
  it('agrupa las nueve categorías en pocas familias, cada una en exactamente una', () => {
    expect(FAMILIES.length).toBeLessThanOrEqual(4);
    expect(FAMILIES.flatMap((f) => f.tabs).sort()).toEqual(TABS.map((t) => t.id).sort());
    // Lo que la revisión de fotos pide mirar (cabello, barba, lentes) queda en una misma familia.
    expect(familyOf('ojos')).toBe(familyOf('cabello'));
    expect(leafTab(familyOf(VOICE_TAB))).toBe(VOICE_TAB);
    expect(leafTab(familyOf('ropa'))).toBeNull();
  });
  it('solo oculta controles que no aplican y permite recuperar barba/lentes cambiando su opción', () => {
    const hair = TABS.find((t) => t.id === 'cabello')!;
    expect(visibleGroups(hair, { ...DEFAULT_AVATAR, hairStyle: 'calvo', facialHair: 'ninguno' }).map((g) => g.key))
      .toEqual(['hairStyle', 'facialHair']);
    expect(visibleGroups(hair, { ...DEFAULT_AVATAR, hairStyle: 'corto', facialHair: 'barba-corta' }).map((g) => g.key))
      .toContain('beardColor');
    const eyes = TABS.find((t) => t.id === 'ojos')!;
    expect(visibleGroups(eyes, { ...DEFAULT_AVATAR, glasses: 'ninguno' }).map((g) => g.key)).not.toContain('glassesColor');
    expect(visibleGroups(eyes, { ...DEFAULT_AVATAR, glasses: 'finos' }).map((g) => g.key)).toContain('glassesColor');
  });
});
