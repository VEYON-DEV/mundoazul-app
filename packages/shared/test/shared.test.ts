import { describe, expect, it } from 'vitest';
import { CLOTH, DEFAULT_AVATAR, HAIR, ISLANDS, mixHex, normalizeAvatar, normalizePeruMobile, rampAt, SKIN } from '../src/index.js';

describe('normalizePeruMobile', () => {
  it('acepta celulares peruanos en varios formatos', () => {
    expect(normalizePeruMobile('987 654 321')).toBe('+51987654321');
    expect(normalizePeruMobile('+51 987-654-321')).toBe('+51987654321');
    expect(normalizePeruMobile('51987654321')).toBe('+51987654321');
  });

  it('rechaza fijos y números incompletos', () => {
    expect(normalizePeruMobile('014567890')).toBeNull();
    expect(normalizePeruMobile('98765432')).toBeNull();
  });
});

describe('normalizeAvatar', () => {
  it('deja pasar un avatar válido', () => {
    expect(normalizeAvatar(DEFAULT_AVATAR)).toEqual(DEFAULT_AVATAR);
  });

  it('cambia solo las piezas que no están en el catálogo', () => {
    const out = normalizeAvatar({ ...DEFAULT_AVATAR, hairColor: 'verde-neon', top: 'polo' });
    expect(out.hairColor).toBe(DEFAULT_AVATAR.hairColor);
    expect(out.top).toBe('polo');
  });

  it('acepta cualquier tono y lo deja en mayúsculas', () => {
    const out = normalizeAvatar({ ...DEFAULT_AVATAR, skin: '#c48a64', top: 'nada' });
    expect(out.skin).toBe('#C48A64');
    expect(out.top).toBe(DEFAULT_AVATAR.top);
  });

  it('acerca al límite las medidas fuera de rango', () => {
    const out = normalizeAvatar({ ...DEFAULT_AVATAR, eyeSize: 7, build: -3.6, wrinkles: '2' });
    expect(out.eyeSize).toBe(2);
    expect(out.build).toBe(-2);
    expect(out.wrinkles).toBe(2);
  });

  it('devuelve el avatar por defecto si llega basura', () => {
    expect(normalizeAvatar(null)).toEqual(DEFAULT_AVATAR);
  });

  it('migra un avatar de la versión 1', () => {
    const out = normalizeAvatar({ v: 1, skin: 'piel-3', hairStyle: 'mono', hairColor: 'gris', accessory: 'sombrero' });
    expect(out.v).toBe(4);
    expect(out.skin).toBe(SKIN['piel-4'].hex);
    expect(out.hairStyle).toBe('mono');
    expect(out.hat).toBe('sombrero-paja');
  });

  it('migra un avatar de la versión 2 a tonos y medidas', () => {
    const out = normalizeAvatar({
      v: 2,
      skin: 'piel-9',
      faceShape: 'alargada',
      eyes: 'grandes',
      brows: 'pobladas',
      nose: 'ancha',
      lines: 'marcadas',
      hairColor: 'negro',
      build: 'robusta',
      height: 'baja',
      topColor: 'vino',
    });
    expect(out).toMatchObject({
      v: 4,
      skin: SKIN['piel-9'].hex,
      faceShape: 'ovalada',
      faceLength: 1,
      eyes: 'redondos',
      eyeSize: 1,
      brows: 'rectas',
      browThickness: 2,
      nose: 'redonda',
      noseWidth: 1,
      wrinkles: 2,
      hairColor: HAIR.negro.hex,
      beardColor: HAIR.negro.hex,
      build: 1,
      height: -1,
      topColor: CLOTH.vino.hex,
    });
  });
});

describe('colores', () => {
  it('mezcla y recorre degradados', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(rampAt(['#000000', '#FFFFFF'], 0)).toBe('#000000');
    expect(rampAt(['#000000', '#FF0000', '#FFFFFF'], 1)).toBe('#FFFFFF');
  });
});

describe('ISLANDS', () => {
  it('conserva 9 islas con la ciudad como punto de partida', () => {
    expect(ISLANDS).toHaveLength(9);
    expect(ISLANDS[0]?.home).toBe(true);
  });

  it('solo Vínculos y Autonomía siguen dormidas', () => {
    expect(ISLANDS.filter((isla) => isla.initialState === 'dormida').map(({ id }) => id)).toEqual(['vinculos', 'autonomia']);
  });
});
