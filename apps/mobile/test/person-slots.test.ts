import { ACCENT_SLOTS, type AccentSlot, type AvatarConfig, DEFAULT_AVATAR, SHAPE_FIELDS } from '@mundoazul/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TABS, visibleGroups } from '../src/features/avatar/editor-tabs';
import { PREVIEW_SIZE } from '../src/lib/previews/types';
import { candidatePreviews, DETAIL_FIELDS, detailBox, detailCamera, detailPreview, detailRig, trying } from '../src/world/avatar-sample-preview';
import { buildPerson, type PersonRig } from '../src/world/person';
import { relativeShade } from '../src/world/person-accessories';
import { wearPiece } from '../src/world/person-materials';
import { rigShape } from './person-legacy-cases';

/*
 * Cada ranura de color v4 pinta una sola pieza, de verdad, y el estudio
 * muestra su control exactamente cuando esa pieza se ve.
 */

type Part = 'head' | 'torso' | 'hips' | 'armL' | 'armR' | 'elbowL' | 'elbowR' | 'legL' | 'legR' | 'kneeL' | 'kneeR';
const PARTS: Part[] = ['head', 'torso', 'hips', 'armL', 'armR', 'elbowL', 'elbowR', 'legL', 'legR', 'kneeL', 'kneeR'];

/** Huella de colores de las mallas propias de cada parte del esqueleto. */
function colorsByPart(rig: PersonRig): Record<Part, string> {
  const out = {} as Record<Part, string>;
  for (const part of PARTS) {
    let h = 2166136261;
    for (const child of rig[part].children) {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) continue;
      const color = mesh.geometry.getAttribute('color').array;
      for (let i = 0; i < color.length; i++) h = Math.imul(h ^ Math.round(color[i]! * 1e5), 16777619);
    }
    out[part] = (h >>> 0).toString(16);
  }
  return out;
}

const changedParts = (a: AvatarConfig, b: AvatarConfig) => {
  const [x, y] = [colorsByPart(buildPerson(a)), colorsByPart(buildPerson(b))];
  return PARTS.filter((p) => x[p] !== y[p]);
};

const look = (patch: Partial<AvatarConfig>) => ({ ...DEFAULT_AVATAR, ...patch }) as AvatarConfig;
const ids = <F extends keyof typeof SHAPE_FIELDS>(field: F) => Object.keys(SHAPE_FIELDS[field]) as AvatarConfig[F][];

/** Dónde se ve cada ranura y con qué piezas. */
const WHERE: Record<AccentSlot, { parts: Part[]; with: Partial<AvatarConfig>[] }> = {
  hatColor: { parts: ['head'], with: ids('hat').filter((h) => h !== 'ninguno').map((hat) => ({ hat })) },
  hatColor2: { parts: ['head'], with: [{ hat: 'chullo' }, { hat: 'panuelo-cabeza' }] },
  neckColor: { parts: ['torso'], with: ids('neck').filter((n) => n !== 'ninguno').map((neck) => ({ neck })) },
  earsColor: { parts: ['head'], with: ids('ears').filter((e) => e !== 'ninguno').map((ears) => ({ ears })) },
  wristColor: { parts: ['elbowL', 'elbowR'], with: ids('wrist').filter((w) => w !== 'ninguno').map((wrist) => ({ wrist })) },
  handColor: { parts: ['elbowL', 'elbowR'], with: ids('hand').filter((h) => h !== 'ninguno').map((hand) => ({ hand })) },
  hairTieColor: { parts: ['head'], with: [{ hairStyle: 'cola' }, { hairStyle: 'trenza' }, { hairStyle: 'recogido' }] },
  topTrimColor: { parts: ['torso', 'hips'], with: [{ top: 'saco' }, { top: 'poncho' }, { pattern: 'andino' }, { top: 'vestido', pattern: 'andino' }] },
  bottomTrimColor: { parts: ['hips'], with: [{ bottom: 'pollera' }, { bottom: 'pollera', top: 'mandil' }] },
  bottomColor2: { parts: ['hips'], with: [{ bottom: 'pollera' }, { bottom: 'pollera', top: 'mandil' }] },
};

describe('ranuras de color v4', () => {
  it.each(ACCENT_SLOTS)('%s pinta solo su pieza, sin mover nada', (slot) => {
    for (const piece of WHERE[slot].with) {
      const base = look({ ...piece, hand: piece.hand ?? 'ninguno', wrist: piece.wrist ?? 'ninguno', ears: piece.ears ?? 'ninguno' });
      const dyed = { ...base, [slot]: '#123456' };
      const parts = changedParts(base, dyed);
      expect(parts.length, `${slot} con ${JSON.stringify(piece)}`).toBeGreaterThan(0);
      for (const part of parts) expect(WHERE[slot].parts, `${slot} tocó ${part}`).toContain(part);
      expect(rigShape(buildPerson(dyed).root)).toBe(rigShape(buildPerson(base).root));
    }
  });

  it('el estudio muestra el control de una ranura exactamente cuando cambia el dibujo', () => {
    const groupOf = new Map(TABS.flatMap((t) => t.groups.map((g) => [g.key, t] as const)));
    const configs: AvatarConfig[] = [DEFAULT_AVATAR, look({ ears: 'ninguno', wrist: 'ninguno' })];
    for (const { with: pieces } of Object.values(WHERE)) for (const piece of pieces) configs.push(look(piece));
    for (const top of ids('top')) configs.push(look({ top, pattern: 'andino' }), look({ top, bottom: 'pollera' }));
    for (const hairStyle of ids('hairStyle')) configs.push(look({ hairStyle, hat: 'panuelo-cabeza' }), look({ hairStyle }));
    for (const config of configs) {
      for (const slot of ACCENT_SLOTS) {
        const tab = groupOf.get(slot)!;
        const shown = visibleGroups(tab, config).some((g) => g.key === slot);
        const effect = changedParts(config, { ...config, [slot]: '#123456' }).length > 0;
        expect(shown, `${slot} en ${JSON.stringify({ top: config.top, pattern: config.pattern, bottom: config.bottom, hat: config.hat, hair: config.hairStyle })}`).toBe(effect);
      }
    }
  });

  it('la canasta y el bastón aceptan otro color y conservan sus acabados', () => {
    expect(relativeShade('#A47A45', '#A47A45', '#8B6236')).toBe('#8B6236');
    expect(relativeShade('#FFFFFF', '#A47A45', '#8B6236')).not.toBe('#FFFFFF');
    const basket = look({ hand: 'canasta', handColor: '#3B6FD8' });
    expect(changedParts(look({ hand: 'canasta' }), basket)).toEqual(['elbowL']);
  });
});

describe('materiales naturales al elegir una pieza', () => {
  it('perlas blancas y aretes dorados se distinguen; un color elegido a mano se respeta', () => {
    const plain = { ...DEFAULT_AVATAR, ears: 'ninguno' } as AvatarConfig;
    expect(wearPiece(plain, 'ears', 'perla').earsColor).toBe('#FAFAF7');
    expect(wearPiece(wearPiece(plain, 'ears', 'perla'), 'ears', 'oro').earsColor).toBe('#D4AF37');
    const silver = { ...wearPiece(plain, 'ears', 'oro'), earsColor: '#B9C0CA' };
    expect(wearPiece(silver, 'ears', 'argollas').earsColor).toBe('#B9C0CA');
    expect(wearPiece(DEFAULT_AVATAR, 'neck', 'collar').neckColor).toBe('#D4AF37');
    expect(wearPiece(wearPiece(DEFAULT_AVATAR, 'neck', 'collar'), 'neck', 'bufanda').neckColor).toBe(DEFAULT_AVATAR.neckColor);
    expect(wearPiece(DEFAULT_AVATAR, 'hand', 'baston').handColor).toBe('#6B4228');
    expect(wearPiece(DEFAULT_AVATAR, 'top', 'saco')).toEqual({ ...DEFAULT_AVATAR, top: 'saco' });
  });
});

describe('vistas de cerca y candidato', () => {
  /** Píxeles por metro en el centro de la pieza, en una celda de hoja de catálogo (374 px). */
  const pixelsPerMeter = (rig: PersonRig, field: (typeof DETAIL_FIELDS)[number]) => {
    const camera = detailCamera(rig, field);
    const center = detailBox(rig, field).getCenter(new THREE.Vector3());
    const dist = camera.position.distanceTo(center);
    return 374 / (2 * dist * Math.tan((camera.fov * Math.PI) / 360));
  };
  /** La pieza más chica de cada campo: una perla, la correa del reloj, el libro. */
  const SMALLEST = { ears: 0.03, wrist: 0.13, hand: 0.15 } as const;

  it.each(DETAIL_FIELDS)('cada %s se ve de al menos 96 px y entera en el cuadro', (field) => {
    for (const id of Object.keys(SHAPE_FIELDS[field])) {
      const rig = detailRig(trying(DEFAULT_AVATAR, field, id), field);
      if (id !== 'ninguno') expect(pixelsPerMeter(rig, field) * SMALLEST[field], `${field}=${id}`).toBeGreaterThanOrEqual(96);
      const camera = detailCamera(rig, field);
      const box = detailBox(rig, field);
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).project(camera);
        expect(Math.abs(p.x), `${field}=${id}`).toBeLessThanOrEqual(1);
        expect(Math.abs(p.y), `${field}=${id}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('las muestras de cerca tienen su propia clave por pieza y por color', () => {
    const keys = Object.keys(SHAPE_FIELDS.ears).map((id) => detailPreview(DEFAULT_AVATAR, 'ears', id).key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(detailPreview({ ...DEFAULT_AVATAR, earsColor: '#123456' }, 'ears', 'perla').key).not.toBe(detailPreview(DEFAULT_AVATAR, 'ears', 'perla').key);
    expect(keys.every((k) => k.startsWith('muestra:avatar-sample-v2:person-v4-1:detalle:ears:'))).toBe(true);
  });

  it('el candidato se dibuja tal cual, con lo que lleva en la mano, en busto y figura', () => {
    const config = look({ hand: 'canasta', handColor: '#3B6FD8', hat: 'chullo' });
    const { busto, figura } = candidatePreviews(config);
    expect(busto.key).not.toBe(figura.key);
    expect(figura.key).toContain('hand=canasta');
    expect(figura.key).toContain('handColor=#3B6FD8');
    for (const shot of [busto, figura]) {
      const frame = shot.create();
      expect(frame.camera).toBeInstanceOf(THREE.PerspectiveCamera);
      frame.dispose();
    }
    expect(PREVIEW_SIZE).toBe(384);
  });
});
