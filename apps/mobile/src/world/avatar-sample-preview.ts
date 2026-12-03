import { AVATAR_FRAMING_VERSION, AVATAR_RENDERER_VERSION, type AvatarConfig } from '@mundoazul/shared';
import * as THREE from 'three';
import type { PreviewSource } from '../lib/previews/types';
import { disposeObject } from './blocks';
import { buildPerson, type DetailField, type PersonRig } from './person';
import { wearPiece } from './person-materials';
import { STAGE_LIGHTS, stageLights } from './stage-lighting';

/*
 * Muestras de tu personaje para elegir viéndolas: su cabeza con los hombros
 * (peinados, barbas, lentes, sombreros…), su figura entera, o de cerca lo
 * pequeño (aretes, muñecas, lo que lleva en la mano); también el espejo del
 * estudio y el candidato de las fotos. Es el mismo personaje de bloques con la
 * opción puesta, con las mismas luces, dibujado por el dibujante de miniaturas
 * compartido: un solo contexto para todas, nunca un lienzo por opción.
 */

/** Campos que se eligen viendo la cabeza y los hombros. */
const BUST_FIELDS = [
  'faceShape', 'eyeBags', 'cheeks', 'mark', 'eyes', 'lashes', 'brows', 'glasses',
  'nose', 'mouth', 'lipstick', 'hairStyle', 'facialHair', 'hat', 'neck',
] as const;
/** Accesorios pequeños: se eligen viéndolos de cerca. */
export const DETAIL_FIELDS = ['ears', 'wrist', 'hand'] as const satisfies readonly DetailField[];

type BustKey = (typeof BUST_FIELDS)[number];
export type SampleKey = BustKey | DetailField;
export type SampleView = 'busto' | 'figura' | 'detalle';
/** El espejo es un busto casi de frente. */
type Shot = SampleView | 'espejo';

export const isSampled = (key: string): key is SampleKey =>
  (BUST_FIELDS as readonly string[]).includes(key) || isDetail(key);
export const isDetail = (key: string): key is DetailField => (DETAIL_FIELDS as readonly string[]).includes(key);

/** Lo que no se ve en el busto: cambiarlo no vuelve a dibujar el espejo ni las cabezas. */
const OFF_BUST: readonly (keyof AvatarConfig)[] = [
  'bottom', 'bottomColor', 'bottomTrimColor', 'bottomColor2', 'shoes', 'shoesColor', 'hand', 'handColor', 'wrist', 'wristColor', 'height', 'belly',
];

/** Giro y altura de la cámara (radianes) y cuánto del cuadro llena lo que se ve. */
const FRAMING: Record<'busto' | 'figura' | 'espejo', { yaw: number; pitch: number; fill: number }> = {
  busto: { yaw: 0.32, pitch: 0.08, fill: 0.92 },
  espejo: { yaw: 0.12, pitch: 0.04, fill: 0.96 },
  figura: { yaw: 0.42, pitch: 0.12, fill: 0.94 },
};
/**
 * De cerca: desde dónde se mira y cuánto mide (en metros del personaje) lo que
 * cabe en el cuadro. Con 374 px por celda, la pieza más chica (una perla de
 * 3 cm) ocupa al menos 96 px. Lo de la mano se mira desde su lado.
 */
const DETAIL: Record<DetailField, { yaw: number; pitch: number; span: number }> = {
  ears: { yaw: 1.2, pitch: 0.12, span: 0.11 },
  wrist: { yaw: -0.5, pitch: 0.5, span: 0.36 },
  hand: { yaw: 0.4, pitch: 0.18, span: 0.3 },
};
const FOV = 28;

/** Encuadre de las muestras; cambia la clave de caché cuando cambia el dibujo o el encuadre. */
const KEY = `muestra:${AVATAR_FRAMING_VERSION}:${AVATAR_RENDERER_VERSION}`;

/**
 * Clave de la imagen: los campos que se ven. Flores y pecas se reparten con
 * todo el personaje como semilla: con ellas, cuenta todo.
 */
function sampleKey(look: AvatarConfig, view: Shot, detail?: DetailField): string {
  const all = (Object.keys(look) as (keyof AvatarConfig)[]).sort();
  const seeded = look.pattern === 'flores' || look.mark === 'pecas';
  const fields = (view === 'busto' || view === 'espejo') && !seeded ? all.filter((f) => !OFF_BUST.includes(f)) : all;
  return `${KEY}:${view}${detail ? `:${detail}` : ''}:${fields.map((f) => `${f}=${look[f]}`).join('|')}`;
}

/** El personaje en reposo, a escala fija, mostrando solo lo de la vista. */
function sampleRig(look: AvatarConfig, view: Shot): PersonRig {
  const rig = buildPerson(look);
  rig.root.scale.setScalar(1);
  const meshes = (o: THREE.Object3D) => o.children.filter((c) => (c as THREE.Mesh).isMesh);
  // La sombra plana del suelo nunca entra; en el busto tampoco las piernas ni la cadera.
  const hidden = view === 'busto' || view === 'espejo' ? [...meshes(rig.root), rig.legL, rig.legR, ...meshes(rig.hips)] : meshes(rig.root);
  for (const o of hidden) o.visible = false;
  rig.root.updateMatrixWorld(true);
  return rig;
}

/** Lo que tiene que caber: la cabeza (con sombrero) y el arranque de los hombros, o la figura entera. */
function subjectBox(rig: PersonRig, view: 'busto' | 'figura'): THREE.Box3 {
  const box = new THREE.Box3();
  const root = view === 'busto' ? rig.head : rig.root;
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.shared) box.expandByObject(o);
  });
  if (view === 'busto') {
    const size = box.getSize(new THREE.Vector3());
    box.min.y -= size.y * 0.32;
    box.expandByVector(new THREE.Vector3(size.x * 0.12, 0, 0));
  }
  return box;
}

const lookFrom = (yaw: number, pitch: number) => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

function placeCamera(center: THREE.Vector3, back: THREE.Vector3, dist: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
  camera.position.copy(center).addScaledVector(back, dist);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  return camera;
}

function sampleCamera(box: THREE.Box3, framing: { yaw: number; pitch: number; fill: number }): THREE.PerspectiveCamera {
  const t = Math.tan((FOV * Math.PI) / 360) * framing.fill;
  // La esfera que envuelve la caja cabe desde cualquier giro.
  const dist = box.getSize(new THREE.Vector3()).length() / 2 / t;
  return placeCamera(box.getCenter(new THREE.Vector3()), lookFrom(framing.yaw, framing.pitch), dist);
}

/**
 * Las muñecas se muestran con los antebrazos hacia adelante y juntos, como
 * quien enseña el reloj: así el reloj y la pulsera caben de cerca a la vez.
 */
function showWrists(rig: PersonRig) {
  for (const [arm, elbow, side] of [[rig.armL, rig.elbowL, -1], [rig.armR, rig.elbowR, 1]] as const) {
    arm.rotation.set(-0.7, 0, -side * 0.5);
    elbow.rotation.set(-0.7, 0, -side * 0.2);
  }
  rig.root.updateMatrixWorld(true);
}

/** La caja, en el espacio del personaje, de lo que se ve de cerca para ese campo. */
export function detailBox(rig: PersonRig, field: DetailField): THREE.Box3 {
  const box = new THREE.Box3();
  for (const spot of rig.details[field]) box.union(spot.box.clone().applyMatrix4(spot.parent.matrixWorld));
  return box;
}

/** Cámara de cerca: mira el centro de la pieza desde su lado y deja en el cuadro `span` metros. */
export function detailCamera(rig: PersonRig, field: DetailField): THREE.PerspectiveCamera {
  const box = detailBox(rig, field);
  const center = box.getCenter(new THREE.Vector3());
  const { yaw, pitch, span } = DETAIL[field];
  const size = box.getSize(new THREE.Vector3());
  // Una pieza larga (el bastón) agranda el cuadro para caber entera.
  const fit = Math.max(span, Math.max(size.x, size.y) * 1.15);
  const side = field === 'hand' && center.x < 0 ? -1 : 1;
  return placeCamera(center, lookFrom(side * yaw, pitch), fit / 2 / Math.tan((FOV * Math.PI) / 360));
}

/** El personaje listo para mirar de cerca ese accesorio (con las muñecas a la vista si es la muñeca). */
export function detailRig(look: AvatarConfig, field: DetailField): PersonRig {
  const rig = sampleRig(look, 'detalle');
  if (field === 'wrist') showWrists(rig);
  return rig;
}

function source(look: AvatarConfig, view: Shot, detail?: DetailField): PreviewSource {
  return {
    key: sampleKey(look, view, detail),
    exposure: STAGE_LIGHTS.exposure,
    create() {
      const rig = detail ? detailRig(look, detail) : sampleRig(look, view);
      const lights = stageLights();
      const scene = new THREE.Scene();
      scene.add(...lights, rig.root);
      const camera = detail ? detailCamera(rig, detail) : sampleCamera(subjectBox(rig, view === 'figura' ? 'figura' : 'busto'), FRAMING[view === 'detalle' ? 'figura' : view]);
      return {
        scene,
        camera,
        dispose() {
          // Solo las geometrías propias: el material de los bloques y la sombra son compartidos.
          disposeObject(rig.root);
          for (const light of lights) light.dispose();
        },
      };
    },
  };
}

/** Lo que lleva en la mano tapa la cabeza o el cuerpo: solo se ve cuando es lo que se elige. */
export const trying = (config: AvatarConfig, field: SampleKey, id: string) => wearPiece(field === 'hand' ? config : { ...config, hand: 'ninguno' }, field, id);

/** La muestra de la opción `id` del campo `field`, puesta sobre tu personaje. */
export function samplePreview(config: AvatarConfig, field: SampleKey, id: string): PreviewSource {
  return isDetail(field) ? detailPreview(config, field, id) : source(trying(config, field, id), 'busto');
}

/** La opción `id` de un accesorio pequeño, vista de cerca sobre tu personaje. */
export function detailPreview(config: AvatarConfig, field: DetailField, id: string): PreviewSource {
  return source(trying(config, field, id), 'detalle', field);
}

/** Tu cara en el espejo del estudio, casi de frente. */
export function mirrorPreview(config: AvatarConfig): PreviewSource {
  return source({ ...config, hand: 'ninguno' }, 'espejo');
}

/** El candidato de las fotos tal cual, sin quitarle nada: su busto y su figura entera. */
export function candidatePreviews(config: AvatarConfig): { busto: PreviewSource; figura: PreviewSource } {
  return { busto: source(config, 'busto'), figura: source(config, 'figura') };
}
