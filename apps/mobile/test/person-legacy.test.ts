import { ACCENT_SLOTS, avatarConfigSchema, avatarConfigV3Schema, normalizeAvatar } from '@mundoazul/shared';
import { describe, expect, it } from 'vitest';
import { buildPerson, neighborConfig } from '../src/world/person';
import golden from './fixtures/person-legacy.json';
import { legacyCases, NEIGHBOR_SEEDS, neighborRand, rigFingerprint, rigShape } from './person-legacy-cases';

/*
 * Paridad con el renderer anterior a v4: la huella de cada caso se tomó con el
 * person.ts de una sola pieza (acento compartido, semilla del JSON v3) antes de
 * separarlo. Migrar un personaje guardado no puede mover ni recolorear nada.
 */

const expected = golden as Record<string, string>;

describe('personaje v4: paridad con v1–v3', () => {
  it.each(legacyCases())('%s se dibuja igual tras migrar', (name, v3) => {
    expect(rigFingerprint(buildPerson(normalizeAvatar(v3)).root)).toBe(expected[name]);
  });

  it.each(NEIGHBOR_SEEDS)('el vecino %i sale igual y es un v4 válido', (seed) => {
    const config = neighborConfig(neighborRand(seed), seed % 2 === 0);
    expect(avatarConfigSchema.safeParse(config).success).toBe(true);
    expect(JSON.stringify(avatarConfigV3Schema.parse({ ...config, v: 3 }))).toBe(expected[`neighbor-config:${seed}`]);
    expect(rigFingerprint(buildPerson(config).root)).toBe(expected[`neighbor:${seed}`]);
    expect(rigFingerprint(buildPerson(config, { cane: true }).root)).toBe(expected[`cane:${seed}`]);
  });

  it('ninguna ranura nueva mueve flores, pecas ni otra geometría', () => {
    const flowery = normalizeAvatar({ ...legacyCases()[0]![1], pattern: 'flores', mark: 'pecas' });
    const base = rigShape(buildPerson(flowery).root);
    for (const slot of ACCENT_SLOTS) expect(rigShape(buildPerson({ ...flowery, [slot]: '#123456' }).root), slot).toBe(base);
  });
});
