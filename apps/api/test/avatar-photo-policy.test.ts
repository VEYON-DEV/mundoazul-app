import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { describe, expect, it } from 'vitest';
import { applyPhotoEvidence, photoEvidenceSchema } from '../src/avatar-ai/photo-policy.js';

const evidence = { personVisible: true, hairLength: 'corto', facialHair: 'ninguno', glassesVisible: false } as const;
describe('propuesta desde observaciones visibles', () => {
  it('el cabello corto no se convierte en melena y una sombra no se convierte en barba', () => {
    const avatar = applyPhotoEvidence({ ...DEFAULT_AVATAR, hairStyle: 'melena-larga', facialHair: 'barba-completa' }, evidence);
    expect(avatar.hairStyle).toBe('corto');
    expect(avatar.facialHair).toBe('ninguno');
    expect(avatar.glasses).toBe('ninguno');
  });
  it('mantiene el flequillo corto y la textura cuando sí son compatibles', () => {
    expect(applyPhotoEvidence({ ...DEFAULT_AVATAR, hairStyle: 'flequillo' }, evidence).hairStyle).toBe('flequillo');
    expect(applyPhotoEvidence({ ...DEFAULT_AVATAR, hairStyle: 'rizado' }, evidence).hairStyle).toBe('rizado');
  });
  it('la incertidumbre no añade barba; evidencia de bigote no añade barba completa', () => {
    expect(applyPhotoEvidence({ ...DEFAULT_AVATAR, facialHair: 'barba-completa' }, { ...evidence, facialHair: 'no-se-distingue' }).facialHair).toBe('ninguno');
    expect(applyPhotoEvidence({ ...DEFAULT_AVATAR, facialHair: 'barba-completa' }, { ...evidence, facialHair: 'bigote' }).facialHair).toBe('bigote');
  });
  it('distingue vello corto visible de una sombra de iluminación', () => {
    expect(photoEvidenceSchema.safeParse({ ...evidence, facialHair: 'solo-sombra' }).success).toBe(false);
    const avatar = applyPhotoEvidence({ ...DEFAULT_AVATAR, facialHair: 'barba-completa' }, { ...evidence, facialHair: 'barba-de-dias' });
    expect(avatar.facialHair).toBe('sombra');
  });
  it('ante pelo incierto conserva textura corta, pero evita inventar melena', () => {
    const uncertain = { ...evidence, hairLength: 'no-se-distingue' } as const;
    expect(applyPhotoEvidence({ ...DEFAULT_AVATAR, hairStyle: 'flequillo' }, uncertain).hairStyle).toBe('flequillo');
    expect(applyPhotoEvidence({ ...DEFAULT_AVATAR, hairStyle: 'melena-larga' }, uncertain).hairStyle).toBe('corto');
  });
  it('lentes claramente visibles requieren una pieza y conservan la compatible', () => {
    const visible = { ...evidence, glassesVisible: true };
    expect(applyPhotoEvidence({ ...DEFAULT_AVATAR, glasses: 'ninguno' }, visible).glasses).toBe('finos');
    expect(applyPhotoEvidence({ ...DEFAULT_AVATAR, glasses: 'redondos' }, visible).glasses).toBe('redondos');
  });
  it('conserva melena y barba cuando están respaldadas, sin inferir género', () => {
    const avatar = applyPhotoEvidence({ ...DEFAULT_AVATAR, hairStyle: 'melena', facialHair: 'barba-corta' }, { ...evidence, hairLength: 'hasta-hombros', facialHair: 'barba-visible' });
    expect(avatar.hairStyle).toBe('melena'); expect(avatar.facialHair).toBe('barba-corta');
  });
  it('sin persona evita devolver una identidad inventada', () => {
    expect(() => applyPhotoEvidence(DEFAULT_AVATAR, { ...evidence, personVisible: false })).toThrow();
  });
});
