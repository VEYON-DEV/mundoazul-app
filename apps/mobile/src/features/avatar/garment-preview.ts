import { AVATAR_RENDERER_VERSION, type AvatarConfig } from '@mundoazul/shared';
import * as THREE from 'three';
import type { PreviewSource } from '../../lib/previews/types';
import { disposeObject } from '../../world/blocks';
import { buildPerson, type PersonRig } from '../../world/person';
import { STAGE_LIGHTS, stageLights } from '../../world/stage-lighting';

/*
 * Miniaturas de la ropa hechas con la prenda de verdad: el mismo personaje de
 * bloques (mismas piezas, colores y luces) con la opción puesta, mostrando solo
 * la parte del cuerpo que viste. Nada se dibuja aparte ni se toma del mundo vivo.
 */

/** Campos de ropa que se eligen viendo la prenda. */
export const PICTURED = ['top', 'pattern', 'bottom', 'shoes'] as const;
export type PicturedKey = (typeof PICTURED)[number];
export const isPictured = (key: string): key is PicturedKey => (PICTURED as readonly string[]).includes(key);

/** Qué parte del cuerpo se ve: el torso con los brazos, de la cintura abajo o los pies. */
export type GarmentView = 'upper' | 'lower' | 'feet';
export const VIEW_OF: Record<PicturedKey, GarmentView> = { top: 'upper', pattern: 'upper', bottom: 'lower', shoes: 'feet' };

/** Piezas del personaje que se esconden: la cabeza, el tronco con brazos y cabeza, las piernas, la cadera con faldas o la sombra. */
export type Part = 'head' | 'torso' | 'legs' | 'pelvis' | 'shadow';
const HIDDEN: Record<GarmentView, readonly Part[]> = {
  upper: ['head', 'legs', 'shadow'],
  lower: ['torso'],
  feet: ['torso', 'pelvis'],
};
/** Prendas de arriba que cuelgan de la cadera (la falda del vestido, el delantal del mandil). */
const FROM_HIPS: readonly string[] = ['vestido', 'mandil'];

/** Lo que se esconde para ver solo la prenda: arriba, también la cadera si la prenda no baja hasta ella. */
export function hiddenParts(look: AvatarConfig, view: GarmentView): readonly Part[] {
  return view === 'upper' && !FROM_HIPS.includes(look.top) ? [...HIDDEN.upper, 'pelvis'] : HIDDEN[view];
}

/**
 * Lo único que cambia lo que se ve en cada vista (según person.ts). La altura
 * no cuenta: la miniatura usa siempre la misma escala. Un test cambia cada uno
 * de los demás campos y comprueba que la parte visible queda idéntica.
 */
export const VIEW_FIELDS: Record<GarmentView, readonly (keyof AvatarConfig)[]> = {
  upper: ['top', 'pattern', 'topColor', 'topColor2', 'topTrimColor', 'skin', 'build', 'belly', 'neck', 'neckColor', 'wrist', 'wristColor', 'bottom', 'bottomColor', 'bottomTrimColor', 'bottomColor2'],
  lower: ['top', 'pattern', 'topColor', 'topColor2', 'topTrimColor', 'skin', 'build', 'bottom', 'bottomColor', 'bottomTrimColor', 'bottomColor2', 'shoes', 'shoesColor'],
  feet: ['top', 'skin', 'build', 'bottom', 'bottomColor', 'shoes', 'shoesColor'],
};

/**
 * Desde dónde se mira cada vista (giro y altura, en radianes). Los pies se
 * encuadran solo hasta `clip` (lo de más arriba queda cortado).
 */
const FRAMING: Record<GarmentView, { yaw: number; pitch: number; clip?: number }> = {
  upper: { yaw: 0.28, pitch: 0.1 },
  lower: { yaw: 0.3, pitch: 0.14 },
  feet: { yaw: 0.7, pitch: 0.36, clip: 0.13 },
};
const FOV = 30;
/** Parte del cuadro que ocupa la prenda: el resto queda de margen. */
const FILL = 0.95;

/**
 * El personaje con `id` puesto en `field`. Lo que lleva en la mano (bastón,
 * bolso…) no es ropa: se deja fuera para que no achique ni tape la prenda.
 */
export const wearing = (config: AvatarConfig, field: PicturedKey, id: string) => ({ ...config, hand: 'ninguno', [field]: id }) as AvatarConfig;

/**
 * Clave de la miniatura: los campos que se ven en esa vista. Las flores se
 * reparten al azar con todo el personaje como semilla, así que con flores
 * cuenta todo y la clave siempre corresponde a su imagen. La semilla es la del
 * personaje sin nada en la mano (ver `wearing`): si la persona lleva algo, las
 * flores de la miniatura quedan repartidas distinto que en su personaje.
 */
export function garmentKey(look: AvatarConfig, field: PicturedKey): string {
  const view = VIEW_OF[field];
  const flowers = look.pattern === 'flores' && view !== 'feet';
  const fields = flowers ? (Object.keys(look).sort() as (keyof AvatarConfig)[]) : VIEW_FIELDS[view];
  return `ropa:${AVATAR_RENDERER_VERSION}:${view}:${fields.map((f) => `${f}=${look[f]}`).join('|')}`;
}

/** Las piezas de `part` dentro del personaje armado. */
export function partsOf(rig: PersonRig, part: Part): THREE.Object3D[] {
  const meshes = (o: THREE.Object3D) => o.children.filter((c) => (c as THREE.Mesh).isMesh);
  switch (part) {
    case 'head':
      return [rig.head];
    case 'torso':
      return [rig.torso];
    case 'legs':
      return [rig.legL, rig.legR];
    case 'pelvis':
      return meshes(rig.hips);
    case 'shadow':
      return meshes(rig.root);
  }
}

/** El personaje con la prenda, en su postura de reposo, mostrando solo la parte de la vista. */
export function garmentRig(look: AvatarConfig, view: GarmentView): PersonRig {
  const rig = buildPerson(look);
  rig.root.scale.setScalar(1);
  for (const part of hiddenParts(look, view)) for (const o of partsOf(rig, part)) o.visible = false;
  rig.root.updateMatrixWorld(true);
  return rig;
}

/** La caja de lo que se ve de la prenda (sin la sombra, que es compartida y plana). */
export function visibleBox(root: THREE.Object3D, view: GarmentView): THREE.Box3 {
  const box = new THREE.Box3();
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.shared) box.expandByObject(o);
  });
  const { clip } = FRAMING[view];
  if (clip !== undefined) box.max.y = Math.min(box.max.y, clip);
  return box;
}

/** Cámara de la vista que encuadra la caja entera, con margen, mirando a su centro. */
export function garmentCamera(box: THREE.Box3, view: GarmentView): THREE.PerspectiveCamera {
  const { yaw, pitch } = FRAMING[view];
  const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const center = box.getCenter(new THREE.Vector3());
  const t = Math.tan((FOV * Math.PI) / 360) * FILL;
  let dist = 0;
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        // Cada esquina tiene que caber de ancho y de alto a la distancia en que queda de la cámara.
        const v = new THREE.Vector3(x, y, z).sub(center);
        const near = v.dot(back);
        dist = Math.max(dist, near + Math.abs(v.dot(right)) / t, near + Math.abs(v.dot(up)) / t);
      }
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
  camera.position.copy(center).addScaledVector(back, dist);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  return camera;
}

/** La miniatura de la opción `id` del campo `field`, vestida sobre tu personaje. */
export function garmentPreview(config: AvatarConfig, field: PicturedKey, id: string): PreviewSource {
  const look = wearing(config, field, id);
  const view = VIEW_OF[field];
  return {
    key: garmentKey(look, field),
    exposure: STAGE_LIGHTS.exposure,
    create() {
      const rig = garmentRig(look, view);
      const lights = stageLights();
      const scene = new THREE.Scene();
      scene.add(...lights, rig.root);
      return {
        scene,
        camera: garmentCamera(visibleBox(rig.root, view), view),
        dispose() {
          // Solo las geometrías propias: el material de los bloques y la sombra son compartidos.
          disposeObject(rig.root);
          for (const light of lights) light.dispose();
        },
      };
    },
  };
}
