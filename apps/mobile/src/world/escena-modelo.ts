import { AVATAR_RENDERER_VERSION, type AvatarConfig, type IslandId } from '@mundoazul/shared';
import * as THREE from 'three';
import { buildChair } from '../features/actividades/movimiento/stage-scenery';
import type { PreviewSource, SceneCapture } from '../lib/previews/types';
import { disposeOwned } from './blocks';
import { prepararCamara } from './escena-camara';
import { CIELO, encuadre, POSE, POSE_YO, PROPORCION, type EscenaUso } from './escena-encuadres';
import { buildIslandScenery } from './island-backdrop';
import { buildPerson } from './person';
import { PersonAnimator } from './person-anim';
import { STAGE_LIGHTS, STAGE_SHADOW, stageLights } from './stage-lighting';

export function buildEscena(avatar: AvatarConfig, island: IslandId, uso: EscenaUso) {
  const shot = encuadre(island, uso);
  const pose = uso === 'yo' ? POSE_YO : POSE[island] ?? POSE.ciudad!;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(CIELO[island][1], 16, 80);
  const scenery = buildIslandScenery(island, 4);
  scene.add(scenery.root);
  const subject = new THREE.Group();
  subject.rotation.y = pose.phi;
  const rig = buildPerson(avatar);
  subject.add(rig.root);
  if (pose.seated) subject.add(buildChair().build({ castShadow: true, receiveShadow: true }));
  if (pose.props) subject.add(pose.props());
  if (pose.inHand) rig.elbowR.add(pose.inHand());
  scene.add(subject);

  const lights = stageLights();
  const sun = lights[1] as THREE.DirectionalLight;
  sun.castShadow = true;
  const radius = 3;
  const shadow = sun.shadow;
  shadow.camera.left = shadow.camera.bottom = -radius;
  shadow.camera.right = shadow.camera.top = radius;
  shadow.camera.near = 0.5;
  shadow.camera.far = 18;
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.setScalar(STAGE_SHADOW.mapSize);
  shadow.radius = STAGE_SHADOW.radius;
  shadow.bias = STAGE_SHADOW.bias;
  shadow.normalBias = STAGE_SHADOW.normalBias;
  scene.add(...lights);

  const animator = new PersonAnimator(rig, { activity: pose.activity });
  animator.snap();
  animator.update(1 / 30);
  const camera = new THREE.PerspectiveCamera(shot.fov, 1, 0.05, 300);
  const resize = (width: number, height: number) => {
    const params = prepararCamara(shot, pose.phi, width, height);
    camera.fov = params.fov;
    camera.aspect = params.aspect;
    camera.position.set(...params.posicion);
    camera.lookAt(...params.objetivo);
    camera.setViewOffset(...params.offset);
  };
  return {
    scene, camera, resize,
    step: (seconds: number) => animator.update(seconds),
    dispose: () => {
      shadow.dispose();
      disposeOwned(subject);
      scenery.dispose();
    },
  };
}

export function avatarPayload(avatar: AvatarConfig): string {
  return JSON.stringify(Object.entries(avatar).sort(([a], [b]) => a.localeCompare(b)));
}

// Bump when the scenery, encoder or camera framing changes for existing uses.
const ESCENA_RENDERER_VERSION = 'escena-v2';
type Size = NonNullable<PreviewSource['size']>;

export function escenaSize(uso: EscenaUso, layout?: Size, density = 1, lowMemory = false): Size {
  const { w, h } = PROPORCION[uso];
  const { width, height } = layout ?? { width: w, height: h };
  const scale = Math.min(density, (lowMemory ? 720 : 1080) / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function keyPart(value: string): string {
  return value.replace(/[^\w-]/gu, (char) => `~${char.codePointAt(0)!.toString(16)}~`);
}

export function escenaKey(avatarKey: string, island: IslandId, uso: EscenaUso, size = escenaSize(uso)): string {
  const identity = [ESCENA_RENDERER_VERSION, AVATAR_RENDERER_VERSION, avatarKey, island, uso].map(keyPart);
  return `${identity.join('.')}.${size.width}x${size.height}`;
}

export function escenaPreview(avatar: AvatarConfig, avatarHash: string, island: IslandId, uso: EscenaUso, size: Size, capture: SceneCapture): PreviewSource {
  return {
    key: escenaKey(avatarHash, island, uso, size),
    size, shadows: true, escena: capture, exposure: STAGE_LIGHTS.exposure,
    create: () => {
      const frame = buildEscena(avatar, island, uso);
      frame.resize(size.width, size.height);
      return frame;
    },
  };
}
