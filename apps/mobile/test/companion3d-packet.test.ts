import { type AvatarConfig, DEFAULT_AVATAR, LEVEL_FIELDS, SHAPE_FIELDS } from '@mundoazul/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildHeadPacket,
  encodeHeadPacket,
  HEADER,
  HEADER_WORDS,
  HeadPacketError,
  headMesh,
  MAX_PACKET_BYTES,
  MAX_VERTICES,
  revisionOf,
  toBase64,
} from '../src/features/companion3d/head-packet';
import { readHeadPacket } from '../src/features/companion3d/head-packet-read';
import { buildPerson } from '../src/world/person';
import { wearPiece } from '../src/world/person-materials';

// La cabeza que el nativo dibuja tiene que ser, triángulo por triángulo, la de PersonRig.head.

type ShapeKey = keyof typeof SHAPE_FIELDS;
type LevelKey = keyof typeof LEVEL_FIELDS;

/** Lo que se ve en la cabeza (sin sombrero que tape el cabello ni pecas que dependan del resto). */
const HEAD_SHAPES: ShapeKey[] = ['faceShape', 'eyeBags', 'cheeks', 'mark', 'eyes', 'lashes', 'brows', 'glasses', 'nose', 'mouth', 'lipstick', 'hairStyle', 'facialHair', 'hat', 'ears'];
const HEAD_LEVELS: LevelKey[] = ['faceWidth', 'faceLength', 'wrinkles', 'earSize', 'eyeSize', 'eyeSpacing', 'eyeHeight', 'browThickness', 'noseSize', 'noseWidth', 'mouthWidth', 'lips', 'hairGray'];
/** Lo que vive en el cuerpo: cambiarlo no puede mover un solo byte de la cabeza. */
const BODY_FIELDS: Partial<AvatarConfig>[] = [
  { top: 'poncho' }, { pattern: 'rayas' }, { topColor: '#123456' }, { bottom: 'pollera' }, { bottomColor: '#654321' },
  { shoes: 'botas' }, { shoesColor: '#0A0A0A' }, { neck: 'bufanda' }, { wrist: 'ambos' }, { hand: 'canasta' },
  { build: 2 }, { height: -2 }, { belly: 2 },
  { neckColor: '#123456' }, { wristColor: '#123456' }, { handColor: '#123456' },
  { topTrimColor: '#123456' }, { bottomTrimColor: '#123456' }, { bottomColor2: '#123456' },
];

const look = (patch: Partial<AvatarConfig>) => ({ ...DEFAULT_AVATAR, ...patch }) as AvatarConfig;
const optionsOf = (field: ShapeKey) => Object.keys(SHAPE_FIELDS[field]);
const srgbToLinear = (c: number) => (c <= 0.04045 ? c * 0.0773993808 : (c * 0.9478672986 + 0.0521327014) ** 2.4);

function rigHeadGeometry(config: AvatarConfig): THREE.BufferGeometry {
  const meshes: THREE.Mesh[] = [];
  buildPerson(config).head.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  expect(meshes).toHaveLength(1);
  return meshes[0]!.geometry;
}

describe('companion3d: geometría auténtica', () => {
  it('copia exactamente los atributos e índices de PersonRig.head', () => {
    const geometry = rigHeadGeometry(DEFAULT_AVATAR);
    const mesh = headMesh(DEFAULT_AVATAR);
    expect(Array.from(mesh.position)).toEqual(Array.from(geometry.attributes.position!.array));
    expect(Array.from(mesh.color)).toEqual(Array.from(geometry.attributes.color!.array));
    expect(Array.from(mesh.index)).toEqual(Array.from(geometry.index!.array));
    mesh.normal.forEach((n, i) => expect(n).toBeCloseTo(geometry.attributes.normal!.array[i]!, 6));
  });

  it('el paquete conserva posiciones exactas, normales y colores dentro de la cuantización', () => {
    const mesh = headMesh(DEFAULT_AVATAR);
    const read = readHeadPacket(encodeHeadPacket(mesh).bytes);
    expect(Array.from(read.positions)).toEqual(Array.from(mesh.position));
    expect(Array.from(read.indices)).toEqual(Array.from(mesh.index));
    for (let i = 0; i < read.vertexCount; i++) {
      for (let c = 0; c < 3; c++) {
        expect(Math.abs(read.normals[i * 4 + c]! / 127 - mesh.normal[i * 3 + c]!)).toBeLessThanOrEqual(0.5 / 127 + 1e-6);
        // Medio escalón sRGB de 8 bits: lo mismo que ya pierde un color hex.
        const back = srgbToLinear(read.colors[i * 4 + c]! / 255);
        expect(Math.abs(back - mesh.color[i * 3 + c]!)).toBeLessThan(0.0065);
      }
      expect(read.colors[i * 4 + 3]).toBe(255);
    }
  });

  it('es determinista: misma configuración, mismos bytes y misma revisión', () => {
    const a = buildHeadPacket(DEFAULT_AVATAR);
    const b = buildHeadPacket({ ...DEFAULT_AVATAR });
    expect(a.bytes).toEqual(b.bytes);
    expect(a.revision).toBe(b.revision);
  });
});

describe('companion3d: la configuración cambia piezas reales', () => {
  const base = buildHeadPacket(DEFAULT_AVATAR);

  it.each(HEAD_SHAPES)('cada opción de %s cambia la cabeza', (field) => {
    for (const option of optionsOf(field)) {
      if (option === DEFAULT_AVATAR[field]) continue;
      // Elegir la pieza le pone su material (perlas blancas, aretes dorados), como en el estudio.
      expect(buildHeadPacket(wearPiece(DEFAULT_AVATAR, field, option)).revision, `${field}=${option}`).not.toBe(base.revision);
    }
  });

  it.each(HEAD_LEVELS)('cada nivel de %s cambia la cabeza', (field) => {
    const { min, max } = LEVEL_FIELDS[field];
    for (let level = min; level <= max; level++) {
      if (level === DEFAULT_AVATAR[field]) continue;
      expect(buildHeadPacket(look({ [field]: level })).revision, `${field}=${level}`).not.toBe(base.revision);
    }
  });

  it.each<[Partial<AvatarConfig>, Partial<AvatarConfig>]>([
    [{}, { skin: '#5A3A22' }],
    [{}, { eyeColor: '#2E6E3E' }],
    [{}, { browColor: '#111111' }],
    [{}, { hairColor: '#7A2E12' }],
    [{}, { glassesColor: '#C0C0C0' }],
    [{ facialHair: 'bigote' }, { beardColor: '#EEEEEE' }],
    [{ hat: 'gorra' }, { hatColor: '#E5484D' }],
    [{ ears: 'oro' }, { earsColor: '#C0C0C0' }],
    [{ hairStyle: 'cola' }, { hairTieColor: '#2E9E5B' }],
    [{ hat: 'chullo' }, { hatColor2: '#2E9E5B' }],
    [{ hat: 'panuelo-cabeza' }, { hatColor2: '#2E9E5B' }],
  ])('el color se ve en la cabeza: %o + %o', (shape, color) => {
    expect(buildHeadPacket(look({ ...shape, ...color })).revision).not.toBe(buildHeadPacket(look(shape)).revision);
  });

  it.each(BODY_FIELDS)('lo del cuerpo no toca la cabeza: %o', (patch) => {
    expect(buildHeadPacket(look(patch)).revision).toBe(base.revision);
  });
});

describe('companion3d: topes del paquete', () => {
  /** La opción con más vértices de cada campo, todas juntas: más pesada que cualquier personaje real. */
  function heaviest(): AvatarConfig {
    let config = { ...DEFAULT_AVATAR };
    for (const field of HEAD_SHAPES) {
      const best = optionsOf(field)
        .map((option) => ({ option, n: headMesh(look({ [field]: option })).position.length }))
        .sort((a, b) => b.n - a.n)[0]!;
      config = { ...config, [field]: best.option };
    }
    return { ...config, wrinkles: 3, hairGray: 3 } as AvatarConfig;
  }

  it('la combinación más pesada cabe con margen y su base64 queda bajo 256 KB', () => {
    const config = heaviest();
    const started = performance.now();
    const packet = buildHeadPacket(config);
    const ms = performance.now() - started;
    const base64 = toBase64(packet.bytes);
    expect(packet.vertexCount).toBeLessThanOrEqual(MAX_VERTICES / 2);
    expect(packet.bytes.length).toBeLessThanOrEqual(MAX_PACKET_BYTES);
    expect(base64.length).toBeLessThan(256 * 1024);
    expect(ms).toBeLessThan(250);
    console.info(`[companion3d] pesada: ${packet.vertexCount} vértices, ${packet.indexCount} índices, ${packet.bytes.length} B, base64 ${base64.length} B, ${ms.toFixed(1)} ms`);
    const normal = buildHeadPacket(DEFAULT_AVATAR);
    console.info(`[companion3d] por defecto: ${normal.vertexCount} vértices, ${normal.bytes.length} B, base64 ${toBase64(normal.bytes).length} B, revisión ${normal.revision}`);
  });

  it('base64 propio coincide con btoa', () => {
    const { bytes } = buildHeadPacket(DEFAULT_AVATAR);
    for (const n of [bytes.length, bytes.length - 1, bytes.length - 2]) {
      expect(toBase64(bytes.subarray(0, n))).toBe(btoa(Array.from(bytes.subarray(0, n), (b) => String.fromCharCode(b)).join('')));
    }
  });

  it('la revisión cambia con un solo byte', () => {
    const { bytes, revision } = buildHeadPacket(DEFAULT_AVATAR);
    const copy = bytes.slice();
    copy[copy.length - 5]! ^= 1;
    expect(revisionOf(copy)).not.toBe(revision);
  });

  it.each([[0, 0, 0], [0, 2, 0], [0, -2, 0], [0.00001, 1, 0]])('rechaza una cámara degenerada: %j', (...eye) => {
    const bytes = buildHeadPacket(DEFAULT_AVATAR).bytes;
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < 3; i++) {
      view.setFloat32((HEADER.eye + i) * 4, eye[i]!, true);
      view.setFloat32((HEADER.target + i) * 4, 0, true);
    }
    expect(() => readHeadPacket(bytes)).toThrow(new HeadPacketError('packet_camera'));
  });

  it('rechaza paquetes rotos antes de dibujar', () => {
    const good = buildHeadPacket(DEFAULT_AVATAR).bytes;
    const broken = (code: string, edit: (view: DataView, bytes: Uint8Array) => Uint8Array | void) => {
      const bytes = good.slice();
      const out = edit(new DataView(bytes.buffer), bytes) ?? bytes;
      expect(() => readHeadPacket(out), code).toThrow(new HeadPacketError(code));
    };
    broken('packet_magic', (v) => v.setUint32(0, 0x12345678, true));
    broken('packet_version', (v) => v.setUint16(4, 2, true));
    broken('packet_size', (_, b) => b.subarray(0, b.length - 4));
    broken('vertex_limit', (v) => v.setUint32(HEADER.vertices * 4, MAX_VERTICES + 1, true));
    broken('index_limit', (v) => v.setUint32(HEADER.indices * 4, 4, true));
    broken('packet_camera', (v) => v.setFloat32(HEADER.fov * 4, 170, true));
    broken('packet_number', (v) => v.setFloat32(HEADER.eye * 4, Number.NaN, true));
    broken('packet_light', (v) => v.setFloat32(HEADER.lights * 4, 3, true));
    broken('packet_motion', (v) => v.setFloat32(HEADER.motion * 4, 240, true));
    const { vertexCount, indexCount } = readHeadPacket(good);
    broken('packet_index', (v) => v.setUint16(HEADER_WORDS * 4 + vertexCount * 20 + (indexCount - 1) * 2, vertexCount, true));
    broken('packet_position', (v) => v.setFloat32(HEADER_WORDS * 4, 50, true));
    broken('packet_normal', (v) => v.setUint32(HEADER_WORDS * 4 + vertexCount * 12, 0, true));
  });
});
