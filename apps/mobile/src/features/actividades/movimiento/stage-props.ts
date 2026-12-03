import * as THREE from 'three';
import { BlockBatch, disposeObject } from '../../../world/blocks';
import type { PersonRig } from '../../../world/person';
import { FOREARM } from '../../../world/person-body';
import { type Activity, EIGHT_REACH, GAIT_STRIDE, PHONE_AT, PHONE_RELEASE, PHONE_X, PHONE_Z, type PhoneStand, STEP } from '../../../world/person-anim';
import { buildChair } from './stage-scenery';

/*
 * Lo que usa tu personaje en los ejercicios de las ruedas: la pelota, las
 * botellas, la toalla y el globo en sus manos o sobre él; la mesa, las botellas
 * del ocho, los obstáculos y el escalón con pasamanos a sus pies. Cuelgan del
 * propio personaje (se escalan con él) y solo se ven en su ejercicio. Antes de
 * la rutina con cámara, el celular que pone de pie en otra silla, en una mesa
 * o en el piso contra una caja.
 */

export interface ExerciseProps {
  /** Muestra lo del ejercicio actual y lo mueve al ritmo de la repetición. */
  update(activity: Activity, cycle: number, stand: PhoneStand): void;
  dispose(): void;
}

/** La mano, medida desde el codo (ver person-upper). */
const HAND_Y = -FOREARM + 0.03;

function piece(parent: THREE.Object3D, build: (b: BlockBatch) => void, at: readonly [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const b = new BlockBatch({ jitter: 0.02, seed: 7 });
  build(b);
  // Sin sombra propia (como las personas) y con matriz viva: algunos se mueven o se aprietan.
  const mesh = b.build({ castShadow: false, receiveShadow: false });
  mesh.matrixAutoUpdate = true;
  mesh.position.set(...at);
  mesh.visible = false;
  parent.add(mesh);
  return mesh;
}

const ball = (b: BlockBatch) => b.boxC(0.11, 0.09, 0.11, '#4FB3E8', 0, 0, 0).boxC(0.09, 0.11, 0.09, '#9BE15D', 0, 0, 0);
// Acostada en el puño, a lo ancho: así se ve en la mano al subirla.
const bottle = (b: BlockBatch) => b.boxC(0.2, 0.06, 0.06, '#8FD0FF', 0, 0, 0).boxC(0.03, 0.035, 0.035, '#2F6FD1', 0.115, 0, 0);
const standingBottle = (b: BlockBatch) => b.box(0.07, 0.17, 0.07, '#8FD0FF', 0, 0, 0).box(0.035, 0.03, 0.035, '#2F6FD1', 0, 0.17, 0);
/** Celular de pie, centrado en su medio: oscuro (se ve sobre la ropa y el pasto) y la pantalla clara mirando a tu personaje (-z). */
const PHONE_H = 0.17;
const phone = (b: BlockBatch) =>
  b.boxC(0.095, PHONE_H, 0.018, '#1F2937', 0, 0, 0).boxC(0.08, 0.14, 0.004, '#DCEFFF', 0, 0.004, -0.01).boxC(0.014, 0.014, 0.004, '#0E2A5C', 0, 0.066, -0.011);
/** Inclinado hacia atrás contra lo que lo sostiene, como queda apoyado de verdad. */
const LEAN = 0.22;

export function attachExerciseProps(rig: PersonRig): ExerciseProps {
  // La pelota asoma por delante del puño.
  const hand = [0, HAND_Y - 0.03, 0.055] as const;
  const ballL = piece(rig.elbowL, ball, hand);
  const ballR = piece(rig.elbowR, ball, hand);
  const bottleL = piece(rig.elbowL, bottle, [0, HAND_Y, 0.01]);
  const bottleR = piece(rig.elbowR, (b) => b.boxC(0.2, 0.06, 0.06, '#8FD0FF', 0, 0, 0).boxC(0.03, 0.035, 0.035, '#2F6FD1', -0.115, 0, 0), [0, HAND_Y, 0.01]);
  // La toalla cruza de una mano a la otra frente a la panza; se retuerce sobre su largo.
  const towel = piece(rig.torso, (b) => {
    b.boxC(0.3, 0.05, 0.05, '#C38BE8', 0, 0, 0);
    for (const x of [-0.1, 0, 0.1]) b.boxC(0.025, 0.055, 0.055, '#F6E6C4', x, 0, 0);
  }, [0, 0.14, 0.27]);
  // Mesa delante, a la altura de las manos (hacer como que te sientas).
  const table = piece(rig.root, (b) => {
    b.box(0.62, 0.035, 0.3, '#B9814E', 0, 0.46, 0);
    for (const [x, z] of [[-0.27, -0.11], [0.27, -0.11], [-0.27, 0.11], [0.27, 0.11]] as const) b.box(0.035, 0.46, 0.035, '#8E5D35', x, 0, z);
  }, [0, 0, 0.42]);
  // Las dos botellas del ocho, de pie en el suelo.
  const eight = new THREE.Group();
  rig.root.add(eight);
  piece(eight, standingBottle, [0, 0, EIGHT_REACH]).visible = true;
  piece(eight, standingBottle, [0, 0, -EIGHT_REACH]).visible = true;
  eight.visible = false;
  // Obstáculos bajos, como cajas de zapatos, que llegan por el camino.
  const spacing = GAIT_STRIDE.obstacleWalk ?? 0.5;
  const obstacles = Array.from({ length: 5 }, () => piece(rig.root, (b) => {
    b.box(0.32, 0.07, 0.11, '#F2A65A', 0, 0, 0);
    b.box(0.33, 0.012, 0.12, '#D9823B', 0, 0.07, 0);
  }));
  // El escalón y su pasamanos a la derecha.
  const stairs = piece(rig.root, (b) => {
    b.box(0.6, STEP.height, 0.36, '#CDBE9F', 0, 0, STEP.z + 0.04);
    b.box(0.62, 0.012, 0.37, '#B8A888', 0, STEP.height, STEP.z + 0.04);
    for (const z of [-0.12, 0.42]) b.box(0.035, 0.6, 0.035, '#8E5D35', 0.3, 0, z);
    b.box(0.04, 0.04, 0.6, '#B9814E', 0.3, 0.58, 0.15);
  });
  const balloon = piece(rig.root, (b) => {
    b.boxC(0.2, 0.22, 0.2, '#E0457B', 0, 0, 0).boxC(0.16, 0.26, 0.16, '#EA6A96', 0, 0, 0);
    b.boxC(0.012, 0.18, 0.012, '#F6E6C4', 0, -0.2, 0);
  });

  // El celular en la mano derecha y, ya soltado, en su lugar. Cada lugar es algo de la casa.
  const inHand = piece(rig.elbowR, phone, [0, HAND_Y - 0.02, 0.04]);
  const onStand = piece(rig.root, phone, [PHONE_X, 0, PHONE_Z]);
  onStand.rotation.x = LEAN;
  const stands: Record<PhoneStand, THREE.Object3D> = {
    // Otra silla mirando a la tuya: el celular sobre el asiento, contra el respaldo.
    silla: piece(rig.root, buildChair, [PHONE_X, 0, PHONE_Z - 0.16]),
    // Una mesa con un tarro detrás que lo sostiene.
    mesa: piece(rig.root, (b) => {
      b.box(0.56, 0.035, 0.36, '#B9814E', 0, PHONE_AT.mesa - PHONE_H / 2 - 0.035, 0.08);
      for (const [x, z] of [[-0.24, -0.06], [0.24, -0.06], [-0.24, 0.22], [0.24, 0.22]] as const) b.box(0.035, PHONE_AT.mesa - PHONE_H / 2 - 0.035, 0.035, '#8E5D35', x, 0, z);
      b.box(0.09, 0.08, 0.09, '#F2A65A', 0, PHONE_AT.mesa - PHONE_H / 2, 0.07);
    }, [PHONE_X, 0, PHONE_Z]),
    // En el piso, sobre dos libros y contra una caja.
    piso: piece(rig.root, (b) => {
      b.box(0.2, 0.018, 0.14, '#E0457B', 0, 0, 0).box(0.18, 0.018, 0.13, '#4FB3E8', 0, 0.018, 0);
      b.box(0.32, 0.1, 0.14, '#D9A066', 0, 0, 0.09).box(0.33, 0.012, 0.15, '#B9814E', 0, 0.1, 0.09);
    }, [PHONE_X, 0, PHONE_Z]),
  };
  // La silla mira a tu personaje: el respaldo queda del otro lado.
  stands.silla.rotation.y = Math.PI;
  const upright = new THREE.Quaternion();
  const parent = new THREE.Quaternion();

  const all = [ballL, ballR, bottleL, bottleR, towel, table, eight, stairs, balloon, inHand, onStand, ...Object.values(stands), ...obstacles];

  return {
    update(activity, cycle, stand) {
      for (const o of all) o.visible = false;
      const u = ((cycle % 1) + 1) % 1;
      const left = Math.floor(cycle) % 2 === 0;
      switch (activity) {
        case 'placePhone': {
          stands[stand].visible = true;
          const held = u < PHONE_RELEASE;
          inHand.visible = held;
          onStand.visible = !held;
          onStand.position.y = PHONE_AT[stand];
          // En la mano va siempre de pie, gire como gire el antebrazo.
          if (held) {
            rig.root.getWorldQuaternion(upright);
            rig.elbowR.getWorldQuaternion(parent);
            inHand.quaternion.copy(parent.invert().multiply(upright));
          }
          break;
        }
        case 'ballSqueeze': {
          const held = left ? ballL : ballR;
          held.visible = true;
          // Se achica un poco al apretarla.
          const squeeze = u > 0.08 && u < 0.88 ? Math.sin(Math.PI * Math.min(1, (u - 0.08) / 0.8)) : 0;
          held.scale.set(1 - 0.18 * squeeze, 1 - 0.25 * squeeze, 1 - 0.18 * squeeze);
          break;
        }
        case 'bottleLift':
          bottleL.visible = true;
          bottleR.visible = true;
          break;
        case 'towelWring':
          towel.visible = true;
          towel.rotation.x = 0.7 * Math.sin(Math.PI * 2 * u);
          break;
        case 'partialSquat':
          table.visible = true;
          break;
        case 'figureEight':
          eight.visible = true;
          break;
        case 'obstacleWalk':
          // A mitad de cada repetición, un obstáculo queda bajo los pies.
          obstacles.forEach((o, j) => {
            o.visible = true;
            o.position.set(0, 0, (j - 1 + 0.5 - u) * spacing);
          });
          break;
        case 'stairStep':
          stairs.visible = true;
          break;
        case 'balloonTap': {
          balloon.visible = true;
          const hop = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.3) / 0.7)));
          balloon.position.set(left ? -0.06 : 0.06, 1.28 + 0.16 * hop, 0.2);
          break;
        }
        default:
          break;
      }
    },
    dispose() {
      for (const o of all) {
        o.removeFromParent();
        disposeObject(o);
      }
    },
  };
}
