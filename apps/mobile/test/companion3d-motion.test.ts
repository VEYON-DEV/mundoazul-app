import { type AvatarConfig, DEFAULT_AVATAR } from '@mundoazul/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  animating,
  type Facing,
  frameBudget,
  HEAD_MOTION,
  HEAD_PHASES,
  type HeadPhase,
  type HeadPose,
  MAX_SWING,
  poseAt,
  REST_POSE,
} from '../src/features/companion3d/head-motion';
import { buildHeadPacket } from '../src/features/companion3d/head-packet';
import { readHeadPacket } from '../src/features/companion3d/head-packet-read';
import { headLights, modelMatrix, viewProjection } from '../src/features/companion3d/head-scene';
import { stageLights, STAGE_LIGHTS } from '../src/world/stage-lighting';

const VSYNC_MS = 1000 / 60;
/** Holgura del nativo para no perder un cuadro por el temblor del vsync. */
const SLACK_MS = 2;

/**
 * El mismo ritmo que render3d/HeadRenderer.kt: un cuadro al cambiar de momento,
 * luego como mucho `fps` por segundo mientras se mueve y uno final ya quieto.
 */
function framesOf(phase: HeadPhase, still: boolean, horizonMs = 120_000): number {
  const m = HEAD_MOTION[phase];
  let frames = 1;
  let last = 0;
  for (let t = VSYNC_MS; t < horizonMs; t += VSYNC_MS) {
    if (!animating(m, t, still)) return frames + (still ? 0 : 1);
    if (t - last >= 1000 / m.fps - SLACK_MS) {
      frames++;
      last = t;
    }
  }
  throw new Error(`${phase} sigue moviéndose después de ${horizonMs} ms`);
}

/** Las poses de un momento cada 10 ms (el vaivén es periódico: 7 s cubren cada canal). */
function* posesOf(phase: HeadPhase, from: HeadPose, facing: Facing): Generator<HeadPose> {
  const m = HEAD_MOTION[phase];
  for (let t = 0; t <= Math.min(7000, Math.max(m.settleMs, m.holdMs)); t += 10) yield poseAt(m, from, t, facing, false);
}

/** Todas las poses que puede tomar cada momento, saliendo de cualquier otro (quieto o a mitad de su vaivén). */
function* everyPose(): Generator<HeadPose> {
  for (const facing of [1, -1] as Facing[]) {
    const starts = [REST_POSE];
    for (const p of HEAD_PHASES) {
      const m = HEAD_MOTION[p];
      starts.push(poseAt(m, REST_POSE, 1e9, facing, true));
      for (const t of [0.25, 0.5, 0.75]) starts.push(poseAt(m, poseAt(m, REST_POSE, 1e9, facing, true), m.holdMs * t, facing, false));
    }
    for (const phase of HEAD_PHASES) for (const from of starts) yield* posesOf(phase, from, facing);
  }
}

describe('companion3d: movimiento acotado por momento', () => {
  it.each(HEAD_PHASES)('%s deja de dibujar al terminar y respeta su tope de cuadros', (phase) => {
    const m = HEAD_MOTION[phase];
    const end = Math.max(m.settleMs, m.holdMs);
    expect(animating(m, end, false)).toBe(false);
    expect(animating(m, end + 60_000, false)).toBe(false);
    const frames = framesOf(phase, false);
    expect(frames).toBeLessThanOrEqual(frameBudget(m, false));
    expect(m.fps).toBeLessThanOrEqual(30);
  });

  it('en reposo dibuja solo mientras se acomoda y después cero cuadros', () => {
    const idle = HEAD_MOTION.idle;
    expect(idle.holdMs).toBe(0);
    expect(animating(idle, idle.settleMs, false)).toBe(false);
    expect(framesOf('idle', false)).toBeLessThanOrEqual(Math.ceil((idle.fps * idle.settleMs) / 1000) + 2);
  });

  it('con las animaciones del sistema apagadas va directo a la pose en un cuadro', () => {
    for (const phase of HEAD_PHASES) {
      expect(framesOf(phase, true)).toBe(1);
      const still = poseAt(HEAD_MOTION[phase], REST_POSE, 0, 1, true);
      const settled = poseAt(HEAD_MOTION[phase], REST_POSE, 1e9, 1, false);
      for (const k of ['pitch', 'yaw', 'roll', 'lift'] as const) expect(still[k]).toBeCloseTo(settled[k], 12);
    }
  });

  it('hablar tiene tope: 45 s a 30 cuadros como máximo, renovable solo con una frase nueva', () => {
    expect(HEAD_MOTION.talking.holdMs).toBeLessThanOrEqual(45_000);
    expect(framesOf('talking', false)).toBeLessThanOrEqual(30 * 45 + 2);
  });

  it('mira hacia el centro: el giro cambia de lado con la posición', () => {
    const right = poseAt(HEAD_MOTION.listening, REST_POSE, 5000, 1, false);
    const left = poseAt(HEAD_MOTION.listening, REST_POSE, 5000, -1, false);
    expect(right.yaw).toBeCloseTo(-left.yaw, 9);
    expect(right.roll).toBeCloseTo(-left.roll, 9);
  });

  it.each(HEAD_PHASES)('%s gira poco: nunca más de MAX_SWING en total', (phase) => {
    for (const facing of [1, -1] as Facing[]) {
      const settled = poseAt(HEAD_MOTION[phase], REST_POSE, 1e9, facing, true);
      for (const pose of posesOf(phase, settled, facing)) expect(Math.abs(pose.pitch) + Math.abs(pose.yaw) + Math.abs(pose.roll)).toBeLessThanOrEqual(MAX_SWING);
    }
  });
});

describe('companion3d: misma escena que three', () => {
  it('la matriz de la cabeza es la de three (Euler YXZ sobre el cuello)', () => {
    const pose = { pitch: 0.21, yaw: -0.33, roll: 0.12, lift: 0.01 };
    const pivot: [number, number, number] = [0.01, 0.02, -0.03];
    const expected = new THREE.Matrix4()
      .makeTranslation(pivot[0], pivot[1] + pose.lift, pivot[2])
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pose.pitch, pose.yaw, pose.roll, 'YXZ')))
      .multiply(new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
    Array.from(modelMatrix(pose, pivot)).forEach((x, i) => expect(x).toBeCloseTo(expected.elements[i]!, 6));
  });

  it('proyección y vista son las de PerspectiveCamera', () => {
    const { camera } = readHeadPacket(buildHeadPacket(DEFAULT_AVATAR).bytes);
    const three = new THREE.PerspectiveCamera(camera.fov, 1.25, camera.near, camera.far);
    three.position.set(...camera.eye);
    three.lookAt(...camera.target);
    three.updateMatrixWorld();
    const expected = three.projectionMatrix.clone().multiply(three.matrixWorldInverse);
    Array.from(viewProjection(camera, 1.25)).forEach((x, i) => expect(x).toBeCloseTo(expected.elements[i]!, 4));
  });

  it('las luces son las del retrato, en lineal y con su intensidad, como las sube three', () => {
    const lights = headLights();
    const [hemi, ...directional] = stageLights() as [THREE.HemisphereLight, ...THREE.DirectionalLight[]];
    expect(lights.sky).toEqual(hemi.color.clone().multiplyScalar(hemi.intensity).toArray());
    expect(lights.ground).toEqual(hemi.groundColor.clone().multiplyScalar(hemi.intensity).toArray());
    directional.forEach((light, i) => {
      expect(lights.colors[i]).toEqual(light.color.clone().multiplyScalar(light.intensity).toArray());
      lights.directions[i]!.forEach((x, k) => expect(x).toBeCloseTo(light.position.clone().normalize().getComponent(k), 9));
    });
    expect(lights.exposure).toBe(STAGE_LIGHTS.exposure);
  });

  it.each<[string, Partial<AvatarConfig>]>([
    ['por defecto', {}],
    ['sombrero de ala ancha', { hat: 'sombrero-paja' }],
    ['afro y barba', { hairStyle: 'afro', facialHair: 'barba-completa' }],
    ['trenza larga', { hairStyle: 'trenza', faceLength: 2 }],
    ['chullo con pompón', { hat: 'chullo', faceWidth: 2 }],
  ])('la cabeza (%s) nunca se sale del cuadro en ninguna pose', (_, patch) => {
    const read = readHeadPacket(buildHeadPacket({ ...DEFAULT_AVATAR, ...patch } as AvatarConfig).bytes);
    const vp = viewProjection(read.camera, 1);
    // Cada esquina distinta de cada caja (el cuadro va pegado a la silueta, no a la caja que la envuelve).
    const seen = new Set<string>();
    const points: number[] = [];
    for (let i = 0; i < read.positions.length; i += 3) {
      const key = `${read.positions[i]},${read.positions[i + 1]},${read.positions[i + 2]}`;
      if (!seen.has(key)) {
        seen.add(key);
        points.push(read.positions[i]!, read.positions[i + 1]!, read.positions[i + 2]!);
      }
    }
    const mvp = new Float32Array(16);
    let worst = 0;
    for (const pose of everyPose()) {
      const m = modelMatrix(pose, read.pivot);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) mvp[c * 4 + r] = vp[r]! * m[c * 4]! + vp[4 + r]! * m[c * 4 + 1]! + vp[8 + r]! * m[c * 4 + 2]! + vp[12 + r]! * m[c * 4 + 3]!;
      for (let i = 0; i < points.length; i += 3) {
        const [x, y, z] = [points[i]!, points[i + 1]!, points[i + 2]!];
        const w = mvp[3]! * x + mvp[7]! * y + mvp[11]! * z + mvp[15]!;
        const nx = (mvp[0]! * x + mvp[4]! * y + mvp[8]! * z + mvp[12]!) / w;
        const ny = (mvp[1]! * x + mvp[5]! * y + mvp[9]! * z + mvp[13]!) / w;
        const nz = (mvp[2]! * x + mvp[6]! * y + mvp[10]! * z + mvp[14]!) / w;
        worst = Math.max(worst, Math.abs(nx), Math.abs(ny));
        if (w <= 0 || nz <= -1 || nz >= 1) throw new Error(`fuera de near/far: ${nz}`);
      }
    }
    console.info(`[companion3d] ${_}: punto más lejano del centro ${worst.toFixed(3)} (1 = borde del cuadro)`);
    expect(worst).toBeLessThan(1);
  });
});
