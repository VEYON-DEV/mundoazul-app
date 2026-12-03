import { type AvatarConfig, legacyAvatarSeed, mixHex } from '@mundoazul/shared';
import * as THREE from 'three';
import { BlockBatch, blobShadow, seeded } from './blocks';
import { addEarrings, addGlasses, addHandItem, addHat, addNeckwear, addWristwear } from './person-accessories';
import { bodyOf, type DetailField, type DetailSpot, HIP_Y, THIGH, TORSO_H, UPPER_ARM } from './person-body';
import { addFace } from './person-face';
import { addFacialHair, addHair } from './person-hair';
import { addLeg, addPelvis } from './person-lower';
import { addArm, addTop } from './person-upper';

export { HIP_Y } from './person-body';
export type { DetailField, DetailSpot } from './person-body';
export { neighborConfig } from './person-neighbors';

/*
 * Personaje tipo Mii hecho de bloques, armado a partir de la lista de piezas.
 * Tiene esqueleto: cadera, torso, cabeza, hombros, codos, piernas y rodillas,
 * para que las animaciones se vean naturales (ver person-anim.ts).
 * Cada parte del cuerpo es una sola malla (unas 11 por persona). Las piezas se
 * arman en person-upper, person-lower, person-face, person-hair y
 * person-accessories; aquí solo se juntan en el esqueleto.
 */

export interface PersonRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  /** Lleva bastón: camina más despacio y con el brazo derecho firme. */
  cane: boolean;
  /** Altura de la cadera (para sentarse a la altura correcta). */
  hipY: number;
  /** Dónde se ven de cerca los accesorios pequeños (aretes, muñecas, lo de la mano). */
  details: Record<DetailField, DetailSpot[]>;
}

export function buildPerson(cfg: AvatarConfig, opts: { cane?: boolean } = {}): PersonRig {
  const body = bodyOf(cfg);
  const { tw, lw, aw } = body;
  const scale = 1 + cfg.height * 0.04;
  // La semilla es la de v3: los colores nuevos no mueven flores ni pecas.
  const rand = seeded(legacyAvatarSeed(cfg));
  const cane = Boolean(opts.cane) || cfg.hand === 'baston';

  /* ---------- Esqueleto ---------- */
  const root = new THREE.Group();
  const hips = group(root, 0, HIP_Y, 0);
  const torso = group(hips, 0, 0, 0);
  const head = group(torso, 0, TORSO_H, 0);
  const shoulderX = tw / 2 + aw / 2;
  const armL = group(torso, -shoulderX, TORSO_H - 0.05, 0);
  const armR = group(torso, shoulderX, TORSO_H - 0.05, 0);
  const elbowL = group(armL, 0, -UPPER_ARM, 0);
  const elbowR = group(armR, 0, -UPPER_ARM, 0);
  const legX = lw / 2 + 0.012;
  const legL = group(hips, -legX, 0, 0);
  const legR = group(hips, legX, 0, 0);
  const kneeL = group(legL, 0, -THIGH, 0);
  const kneeR = group(legR, 0, -THIGH, 0);
  const details: PersonRig['details'] = { ears: [], wrist: [], hand: [] };

  // El orden importa: torso, cadera y cabeza toman números de la misma semilla.
  const T = new BlockBatch();
  addTop(T, cfg, body, rand);
  addNeckwear(T, cfg, body);
  torso.add(T.build());

  const P = new BlockBatch();
  addPelvis(P, cfg, body, rand);
  hips.add(P.build());

  const H = new BlockBatch();
  const face = addFace(H, cfg, rand);
  if (cfg.hat !== 'panuelo-cabeza') {
    const hair = mixHex(cfg.hairColor, '#C9CCD1', cfg.hairGray * 0.12);
    const streak = mixHex(cfg.hairColor, '#ECEDEF', 0.75);
    addHair(H, cfg.hairStyle, hair, cfg.hairTieColor, face, cfg.hairGray, streak);
  }
  addFacialHair(H, cfg.facialHair, cfg.beardColor, cfg.skin, face);
  addGlasses(H, cfg.glasses, cfg.glassesColor, face);
  details.ears.push({ parent: head, box: addEarrings(H, cfg, face) });
  addHat(H, cfg, face);
  head.add(H.build());

  for (const side of [-1, 1] as const) {
    const U = new BlockBatch();
    const F = new BlockBatch();
    const elbow = side === -1 ? elbowL : elbowR;
    addArm(U, F, cfg, aw);
    details.wrist.push({ parent: elbow, box: addWristwear(F, cfg, aw, side) });
    const item = addHandItem(F, cfg, aw, side, cane);
    if (item) details.hand.push({ parent: elbow, box: item });
    (side === -1 ? armL : armR).add(U.build());
    elbow.add(F.build());
  }

  for (const side of [-1, 1] as const) {
    const Th = new BlockBatch();
    const Sh = new BlockBatch();
    addLeg(Th, Sh, cfg, lw, side);
    (side === -1 ? legL : legR).add(Th.build());
    (side === -1 ? kneeL : kneeR).add(Sh.build());
  }

  // Las personas no proyectan sombra real (es cara: duplica el dibujo de cada
  // pieza); llevan una sombra suave bajo los pies.
  root.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
  root.add(blobShadow(0.62));
  root.scale.setScalar(scale);
  return { root, hips, torso, head, armL, armR, elbowL, elbowR, legL, legR, kneeL, kneeR, cane, hipY: HIP_Y * scale, details };
}

function group(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
