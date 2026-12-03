import * as THREE from 'three';
import { STAGE_LIGHTS } from '../../world/stage-lighting';
import { HEAD_MOTION, HEAD_PHASES, type HeadPose, REST_POSE } from './head-motion';

/*
 * Luces, cámara y matrices de la cabeza 3D sobre otras apps. Las luces son las
 * del retrato (stage-lighting.ts) ya convertidas como lo hace three: colores
 * hex en sRGB pasados a lineal y multiplicados por su intensidad, y cada luz
 * direccional apuntando desde su posición hacia el origen. Las matrices son las
 * mismas fórmulas que usa el dibujante nativo (render3d/HeadMath.kt), en
 * columnas como las espera OpenGL.
 */

type Vec3 = [number, number, number];

export interface HeadLights {
  sky: Vec3;
  ground: Vec3;
  /** Sol, relleno y contraluz: dirección hacia la luz (unitaria) y color lineal × intensidad. */
  directions: [Vec3, Vec3, Vec3];
  colors: [Vec3, Vec3, Vec3];
  exposure: number;
}

export interface HeadCamera {
  fov: number;
  eye: Vec3;
  target: Vec3;
  near: number;
  far: number;
}

/** Same admission rule as native HeadMath.canLook: no coincident or vertical look vector. */
export function canLook(eye: Vec3, target: Vec3): boolean {
  const [x, y, z] = eye.map((value, i) => value - target[i]!) as Vec3;
  const distance = Math.hypot(x, y, z);
  return distance >= 1e-3 && Math.hypot(x, z) / distance >= 1e-3;
}

/** Casi de frente, como el espejo del probador; `fill` es lo que llena la cabeza en su pose más extrema. */
export const HEAD_FRAMING = { yaw: 0.12, pitch: 0.04, fill: 0.92, fov: 28 } as const;

export function headLights(): HeadLights {
  const linear = (hex: number, intensity: number) => new THREE.Color(hex).multiplyScalar(intensity).toArray() as Vec3;
  const toward = (p: readonly [number, number, number]) => new THREE.Vector3(...p).normalize().toArray() as Vec3;
  const { sky, key, fill, rim, exposure } = STAGE_LIGHTS;
  return {
    sky: linear(sky.color, sky.intensity),
    ground: linear(sky.ground, sky.intensity),
    directions: [toward(key.position), toward(fill.position), toward(rim.position)],
    colors: [linear(key.color, key.intensity), linear(fill.color, fill.intensity), linear(rim.color, rim.intensity)],
    exposure,
  };
}

/** Cada momento en su pose ± cada vaivén, mirando a cada lado, y el reposo: lo que la cámara tiene que encuadrar. */
function extremes(): HeadPose[] {
  const out: HeadPose[] = [REST_POSE];
  for (const phase of HEAD_PHASES) {
    const m = HEAD_MOTION[phase];
    for (const facing of [1, -1]) {
      for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) {
        const sign = (bit: number) => (k & bit ? 1 : -1);
        out.push({ pitch: m.pitch + sign(1) * m.pitchAmp, yaw: m.yaw * facing + sign(2) * m.yawAmp, roll: -m.roll * facing + sign(4) * m.rollAmp, lift: m.lift });
      }
    }
  }
  return out;
}

/**
 * Cámara lo más cerca posible sin que la cabeza se salga en ninguna pose
 * extrema: con la cámara mirando a `center` desde `back`, un punto llena
 * f·|x| / (d − z) del cuadro, así que la distancia mínima sale directa.
 * Near y far envuelven lo que se dibuja para no gastar precisión de profundidad.
 */
export function headCamera(positions: Float32Array, pivot: Vec3): HeadCamera {
  const { yaw, pitch, fill, fov } = HEAD_FRAMING;
  const f = 1 / Math.tan((fov * Math.PI) / 360);
  const back = normalize([Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]);
  const right = normalize(cross([0, 1, 0], back));
  const up = cross(back, right);
  // Cada caja repite sus 8 esquinas en 24 vértices: basta con las distintas.
  const points = new Map<string, Vec3>();
  for (let i = 0; i < positions.length; i += 3) points.set(`${positions[i]},${positions[i + 1]},${positions[i + 2]}`, [positions[i]!, positions[i + 1]!, positions[i + 2]!]);
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points.values()) for (let c = 0; c < 3; c++) [min[c], max[c]] = [Math.min(min[c]!, p[c]!), Math.max(max[c]!, p[c]!)];
  const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  let dist = 0;
  let front = -Infinity;
  let rear = Infinity;
  for (const pose of extremes()) {
    const m = modelMatrix(pose, pivot);
    for (const [x, y, z] of points.values()) {
      const w: Vec3 = [0, 1, 2].map((r) => m[r]! * x + m[4 + r]! * y + m[8 + r]! * z + m[12 + r]! - center[r]!) as Vec3;
      const qz = dot(back, w);
      dist = Math.max(dist, qz + (f * Math.max(Math.abs(dot(right, w)), Math.abs(dot(up, w)))) / fill);
      front = Math.max(front, qz);
      rear = Math.min(rear, qz);
    }
  }
  const eye: Vec3 = [center[0] + back[0] * dist, center[1] + back[1] * dist, center[2] + back[2] * dist];
  return { fov, eye, target: center, near: Math.max(0.01, (dist - front) * 0.8), far: (dist - rear) * 1.25 };
}

/** Gira la cabeza sobre el cuello (yaw, luego pitch, luego roll) y la levanta `lift`. */
export function modelMatrix(pose: HeadPose, pivot: Vec3): Float32Array {
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(pose.yaw), Math.sin(pose.yaw), Math.cos(pose.pitch), Math.sin(pose.pitch), Math.cos(pose.roll), Math.sin(pose.roll)];
  // R = Ry · Rx · Rz, por filas.
  const r = [
    cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
    cx * sz, cx * cz, -sx,
    -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
  ];
  const [px, py, pz] = pivot;
  const t = [
    px - (r[0]! * px + r[1]! * py + r[2]! * pz),
    py + pose.lift - (r[3]! * px + r[4]! * py + r[5]! * pz),
    pz - (r[6]! * px + r[7]! * py + r[8]! * pz),
  ];
  return Float32Array.of(r[0]!, r[3]!, r[6]!, 0, r[1]!, r[4]!, r[7]!, 0, r[2]!, r[5]!, r[8]!, 0, t[0]!, t[1]!, t[2]!, 1);
}

/** Proyección × vista para un cuadro de `aspect` (ancho / alto). */
export function viewProjection(camera: HeadCamera, aspect: number): Float32Array {
  const f = 1 / Math.tan((camera.fov * Math.PI) / 360);
  const { near: n, far: fa } = camera;
  const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0];
  const [ex, ey, ez] = camera.eye;
  const z = normalize([ex - camera.target[0], ey - camera.target[1], ez - camera.target[2]]);
  const x = normalize(cross([0, 1, 0], z));
  const y = cross(z, x);
  const view = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, camera.eye), -dot(y, camera.eye), -dot(z, camera.eye), 1];
  return multiply(proj, view);
}

function multiply(a: readonly number[], b: readonly number[]): Float32Array {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r]! * b[c * 4 + k]!;
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
