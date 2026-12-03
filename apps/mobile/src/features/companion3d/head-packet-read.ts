import { HEAD_PHASES, MOTION_FLOATS, type PhaseMotion } from './head-motion';
import { HEADER, HEADER_WORDS, HeadPacketError, MAX_INDICES, MAX_PACKET_BYTES, MAX_VERTICES, PACKET_MAGIC, PACKET_VERSION, packetBytes } from './head-packet';
import { canLook, type HeadCamera, type HeadLights } from './head-scene';

/*
 * Lectura del paquete con las mismas reglas que render3d/HeadPacket.kt: el
 * nativo rechaza cualquier campo fuera de tope antes de tocar OpenGL. Aquí sirve
 * para probar que lo que arma JS siempre pasa esa puerta, y al banco web para
 * dibujar exactamente esos bytes.
 */

type Vec3 = [number, number, number];

export interface ReadPacket {
  vertexCount: number;
  indexCount: number;
  min: Vec3;
  max: Vec3;
  pivot: Vec3;
  camera: HeadCamera;
  lights: HeadLights;
  motion: PhaseMotion[];
  /** Vistas sobre los mismos bytes, listas para subir a la GPU. */
  positions: Float32Array;
  normals: Int8Array;
  colors: Uint8Array;
  indices: Uint16Array;
}

export function readHeadPacket(bytes: Uint8Array): ReadPacket {
  if (bytes.length < HEADER_WORDS * 4 || bytes.length > MAX_PACKET_BYTES) fail('packet_size');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (word: number) => view.getUint32(word * 4, true);
  const f32 = (word: number) => {
    const x = view.getFloat32(word * 4, true);
    if (!Number.isFinite(x)) fail('packet_number');
    return x;
  };
  const vec = (word: number): Vec3 => [f32(word), f32(word + 1), f32(word + 2)];
  if (u32(HEADER.magic) !== PACKET_MAGIC) fail('packet_magic');
  if (view.getUint16(HEADER.version * 4, true) !== PACKET_VERSION || view.getUint16(HEADER.version * 4 + 2, true) !== HEADER_WORDS) fail('packet_version');
  if (u32(HEADER.phases) !== HEAD_PHASES.length) fail('packet_phases');
  const vertexCount = u32(HEADER.vertices);
  const indexCount = u32(HEADER.indices);
  if (vertexCount < 1 || vertexCount > MAX_VERTICES) fail('vertex_limit');
  if (indexCount < 3 || indexCount > MAX_INDICES || indexCount % 3 !== 0) fail('index_limit');
  if (bytes.length !== packetBytes(vertexCount, indexCount)) fail('packet_size');

  const min = vec(HEADER.min);
  const max = vec(HEADER.max);
  const pivot = vec(HEADER.pivot);
  if ([...min, ...max, ...pivot].some((x) => Math.abs(x) > 16) || min.some((x, i) => x > max[i]!)) fail('packet_bounds');
  const camera: HeadCamera = { fov: f32(HEADER.fov), eye: vec(HEADER.eye), target: vec(HEADER.target), near: f32(HEADER.near), far: f32(HEADER.far) };
  if (camera.fov < 5 || camera.fov > 90 || camera.near <= 0 || camera.far <= camera.near || camera.far > 1000 || !canLook(camera.eye, camera.target)) fail('packet_camera');
  const light = (word: number) => {
    const c = vec(word);
    if (c.some((x) => x < 0 || x > 64)) fail('packet_light');
    return c;
  };
  const unit = (word: number) => {
    const d = vec(word);
    if (Math.abs(Math.hypot(...d) - 1) > 1e-3) fail('packet_light');
    return d;
  };
  const lights: HeadLights = {
    sky: light(HEADER.sky),
    ground: light(HEADER.ground),
    directions: [unit(HEADER.lights), unit(HEADER.lights + 6), unit(HEADER.lights + 12)],
    colors: [light(HEADER.lights + 3), light(HEADER.lights + 9), light(HEADER.lights + 15)],
    exposure: f32(HEADER.exposure),
  };
  if (lights.exposure <= 0 || lights.exposure > 8) fail('packet_light');
  const motion = HEAD_PHASES.map((_, i) => readMotion(f32, HEADER.motion + i * MOTION_FLOATS));

  let at = HEADER_WORDS * 4;
  const positions = new Float32Array(bytes.buffer.slice(bytes.byteOffset + at, bytes.byteOffset + at + vertexCount * 12));
  at += vertexCount * 12;
  const normals = new Int8Array(bytes.buffer, bytes.byteOffset + at, vertexCount * 4);
  at += vertexCount * 4;
  const colors = new Uint8Array(bytes.buffer, bytes.byteOffset + at, vertexCount * 4);
  at += vertexCount * 4;
  const indices = new Uint16Array(bytes.buffer.slice(bytes.byteOffset + at, bytes.byteOffset + at + indexCount * 2));
  const eps = 1e-4;
  for (let i = 0; i < positions.length; i++) {
    const x = positions[i]!;
    if (!Number.isFinite(x) || x < min[i % 3]! - eps || x > max[i % 3]! + eps) fail('packet_position');
  }
  for (let i = 0; i < vertexCount; i++) {
    if (normals[i * 4]! === 0 && normals[i * 4 + 1]! === 0 && normals[i * 4 + 2]! === 0) fail('packet_normal');
  }
  for (const i of indices) if (i >= vertexCount) fail('packet_index');
  return { vertexCount, indexCount, min, max, pivot, camera, lights, motion, positions, normals, colors, indices };
}

function readMotion(f32: (word: number) => number, w: number): PhaseMotion {
  const m: PhaseMotion = {
    fps: f32(w), holdMs: f32(w + 1), settleMs: f32(w + 2),
    pitch: f32(w + 3), yaw: f32(w + 4), roll: f32(w + 5),
    pitchAmp: f32(w + 6), yawAmp: f32(w + 7), rollAmp: f32(w + 8),
    lift: f32(w + 9), hz: f32(w + 10),
  };
  const ok =
    m.fps >= 0 && m.fps <= 60 && m.holdMs >= 0 && m.holdMs <= 120_000 && m.settleMs >= 0 && m.settleMs <= 5000 &&
    [m.pitch, m.yaw, m.roll].every((a) => Math.abs(a) <= 1) &&
    [m.pitchAmp, m.yawAmp, m.rollAmp].every((a) => Math.abs(a) <= 0.5) &&
    Math.abs(m.lift) <= 0.1 && m.hz >= 0 && m.hz <= 8;
  if (!ok) fail('packet_motion');
  return m;
}

function fail(code: string): never {
  throw new HeadPacketError(code);
}
