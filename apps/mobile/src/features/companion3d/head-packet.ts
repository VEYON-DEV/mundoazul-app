import type { AvatarConfig } from '@mundoazul/shared';
import * as THREE from 'three';
import { BLOCK_MATERIAL, disposeObject } from '../../world/blocks';
import { buildPerson } from '../../world/person';
import { HEAD_PHASES, MOTION_FLOATS, motionFloats } from './head-motion';
import { canLook, type HeadCamera, headCamera, headLights, type HeadLights } from './head-scene';

/*
 * Paquete de la cabeza 3D para el dibujante nativo sobre otras apps: los mismos
 * triángulos que arma buildPerson para PersonRig.head (sin volver a inventar la
 * cara), con sus luces, su cámara y la tabla de movimiento. Binario, en orden
 * little-endian, versión 1:
 *
 *   cabecera  HEADER_WORDS palabras de 4 bytes (ver HEADER)
 *   posición  float32 × 3 por vértice (espacio de la cabeza, el cuello en el origen)
 *   normal    int8 normalizado × 4 por vértice (x, y, z, 0)
 *   color     uint8 sRGB × 4 por vértice (r, g, b, 255); el shader lo vuelve lineal
 *   índices   uint16 por índice, con relleno hasta múltiplo de 4
 *
 * El dibujante nativo (render3d/HeadPacket.kt) valida cada campo con los mismos topes.
 */

export const PACKET_MAGIC = 0x33485a4d; // «MZH3»
export const PACKET_VERSION = 1;
export const MAX_VERTICES = 8192;
export const MAX_INDICES = 12288;

/** Posición (en palabras) de cada campo de la cabecera. */
export const HEADER = {
  magic: 0,
  version: 1, // uint16 versión | uint16 palabras de cabecera
  vertices: 2,
  indices: 3,
  min: 4,
  max: 7,
  pivot: 10,
  fov: 13,
  eye: 14,
  target: 17,
  near: 20,
  far: 21,
  sky: 22,
  ground: 25,
  lights: 28, // 3 × (dirección, color)
  exposure: 46,
  phases: 47,
  motion: 48,
} as const;
export const HEADER_WORDS = HEADER.motion + HEAD_PHASES.length * MOTION_FLOATS;

export const MAX_PACKET_BYTES = packetBytes(MAX_VERTICES, MAX_INDICES);

export interface HeadPacket {
  bytes: Uint8Array;
  /**
   * Identificador compacto (FNV-1a de 32 bits y largo) para caché y registros. No es autoritativo:
   * dos cabezas distintas pueden compartirlo; el nativo compara un SHA-256 antes de omitir una cabeza.
   */
  revision: string;
  vertexCount: number;
  indexCount: number;
}

export interface HeadMesh {
  position: Float32Array;
  normal: Float32Array;
  /** Lineal, como lo guarda BlockBatch. */
  color: Float32Array;
  index: Uint16Array;
}

export class HeadPacketError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Los triángulos de la cabeza de este personaje, tal como los dibuja el mundo. */
export function headMesh(config: AvatarConfig): HeadMesh {
  const rig = buildPerson(config);
  try {
    const parts: THREE.Mesh[] = [];
    rig.head.updateMatrixWorld(true);
    const toHead = rig.head.matrixWorld.clone().invert();
    rig.head.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      // Un material distinto (transparente, con textura) no cabe en este paquete: mejor fallar que dibujar otra cara.
      if (mesh.material !== BLOCK_MATERIAL) throw new HeadPacketError('head_material');
      parts.push(mesh);
    });
    if (parts.length === 0) throw new HeadPacketError('head_empty');
    return merge(parts, toHead);
  } finally {
    disposeObject(rig.root);
  }
}

export function buildHeadPacket(config: AvatarConfig): HeadPacket {
  return encodeHeadPacket(headMesh(config));
}

export function encodeHeadPacket(mesh: HeadMesh): HeadPacket {
  const vertexCount = mesh.position.length / 3;
  const indexCount = mesh.index.length;
  if (vertexCount < 1 || vertexCount > MAX_VERTICES) throw new HeadPacketError('vertex_limit');
  if (indexCount < 3 || indexCount > MAX_INDICES || indexCount % 3 !== 0) throw new HeadPacketError('index_limit');
  const { min, max } = bounds(mesh.position);
  const pivot: [number, number, number] = [0, 0, 0];
  const camera = headCamera(mesh.position, pivot);
  if (!canLook(camera.eye, camera.target)) throw new HeadPacketError('packet_camera');
  const bytes = new Uint8Array(packetBytes(vertexCount, indexCount));
  const view = new DataView(bytes.buffer);
  writeHeader(view, vertexCount, indexCount, [min, max, pivot], camera, headLights());
  let at = HEADER_WORDS * 4;
  for (const v of mesh.position) at = putF32(view, at, v);
  for (let i = 0; i < vertexCount; i++) {
    for (let c = 0; c < 3; c++) view.setInt8(at++, Math.round(clamp(mesh.normal[i * 3 + c]!, -1, 1) * 127));
    view.setInt8(at++, 0);
  }
  for (let i = 0; i < vertexCount; i++) {
    for (let c = 0; c < 3; c++) view.setUint8(at++, Math.round(linearToSrgb(clamp(mesh.color[i * 3 + c]!, 0, 1)) * 255));
    view.setUint8(at++, 255);
  }
  for (const i of mesh.index) {
    view.setUint16(at, i, true);
    at += 2;
  }
  return { bytes, revision: revisionOf(bytes), vertexCount, indexCount };
}

export function packetBytes(vertices: number, indices: number): number {
  return HEADER_WORDS * 4 + vertices * 20 + Math.ceil((indices * 2) / 4) * 4;
}

/** FNV-1a de 32 bits y largo: identificador compacto no autoritativo; deduplicar exige comparar todo el contenido. */
export function revisionOf(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return `${h.toString(16).padStart(8, '0')}-${bytes.length.toString(16)}`;
}

/** Base64 sin depender de btoa (Hermes y Node lo dan distinto): para el puente con el nativo. */
export function toBase64(bytes: Uint8Array): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += abc[(n >> 18) & 63]! + abc[(n >> 12) & 63]! + (i + 1 < bytes.length ? abc[(n >> 6) & 63]! : '=') + (i + 2 < bytes.length ? abc[n & 63]! : '=');
  }
  return out;
}

function writeHeader(
  view: DataView,
  vertexCount: number,
  indexCount: number,
  [min, max, pivot]: [number, number, number][],
  camera: HeadCamera,
  lights: HeadLights,
) {
  const word = (i: number) => i * 4;
  const vec = (i: number, v: readonly number[]) => v.forEach((x, k) => view.setFloat32(word(i + k), x, true));
  view.setUint32(word(HEADER.magic), PACKET_MAGIC, true);
  view.setUint16(word(HEADER.version), PACKET_VERSION, true);
  view.setUint16(word(HEADER.version) + 2, HEADER_WORDS, true);
  view.setUint32(word(HEADER.vertices), vertexCount, true);
  view.setUint32(word(HEADER.indices), indexCount, true);
  vec(HEADER.min, min!);
  vec(HEADER.max, max!);
  vec(HEADER.pivot, pivot!);
  vec(HEADER.fov, [camera.fov]);
  vec(HEADER.eye, camera.eye);
  vec(HEADER.target, camera.target);
  vec(HEADER.near, [camera.near, camera.far]);
  vec(HEADER.sky, lights.sky);
  vec(HEADER.ground, lights.ground);
  lights.directions.forEach((d, i) => {
    vec(HEADER.lights + i * 6, d);
    vec(HEADER.lights + i * 6 + 3, lights.colors[i]!);
  });
  vec(HEADER.exposure, [lights.exposure]);
  view.setUint32(word(HEADER.phases), HEAD_PHASES.length, true);
  vec(HEADER.motion, Array.from(motionFloats()));
}

function merge(parts: THREE.Mesh[], toHead: THREE.Matrix4): HeadMesh {
  let vertices = 0;
  let indices = 0;
  for (const { geometry } of parts) {
    vertices += geometry.attributes.position!.count;
    indices += geometry.index ? geometry.index.count : geometry.attributes.position!.count;
  }
  if (vertices > MAX_VERTICES) throw new HeadPacketError('vertex_limit');
  const out: HeadMesh = { position: new Float32Array(vertices * 3), normal: new Float32Array(vertices * 3), color: new Float32Array(vertices * 3), index: new Uint16Array(indices) };
  const v = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  let vo = 0;
  let io = 0;
  for (const mesh of parts) {
    const local = toHead.clone().multiply(mesh.matrixWorld);
    normalMatrix.getNormalMatrix(local);
    const { position, normal, color } = mesh.geometry.attributes;
    if (!position || !normal || !color || color.itemSize !== 3) throw new HeadPacketError('head_attributes');
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(local).toArray(out.position, (vo + i) * 3);
      v.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize().toArray(out.normal, (vo + i) * 3);
      for (let c = 0; c < 3; c++) out.color[(vo + i) * 3 + c] = color.getComponent(i, c);
    }
    const index = mesh.geometry.index;
    for (let i = 0; i < (index ? index.count : position.count); i++) out.index[io++] = vo + (index ? index.getX(i) : i);
    vo += position.count;
  }
  return out;
}

function bounds(position: Float32Array): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    min[i % 3] = Math.min(min[i % 3]!, position[i]!);
    max[i % 3] = Math.max(max[i % 3]!, position[i]!);
  }
  return { min, max };
}

function putF32(view: DataView, at: number, value: number): number {
  view.setFloat32(at, value, true);
  return at + 4;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** La misma curva que sRGBTransferOETF de three. */
export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** 0.41666 - 0.055;
}
