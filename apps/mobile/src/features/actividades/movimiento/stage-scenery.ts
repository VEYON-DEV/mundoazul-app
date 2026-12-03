import * as THREE from 'three';
import { buildIslandScenery } from '../../../world/island-backdrop';
import { BlockBatch, blobShadow, seeded } from '../../../world/blocks';
import { CHAIR_GRIP, SEAT_HEIGHT } from '../../../world/person-anim';

/*
 * Lugares de bloques donde tu personaje hace ejercicio: la silla firme en el
 * Valle del Movimiento y el camino que pasa bajo sus pies. Solo arman la
 * escena; quién se para dónde y la cámara viven en ExerciseStage.
 */

export interface StageSet {
  root: THREE.Group;
  /** Lo que se corre bajo los pies al caminar (solo en el camino). */
  ground: THREE.Group | null;
}

/* Silla (sin escalar; se escala con el personaje para que le quede a la medida). */
const CHAIR_W = 0.46;
export const BACK_Z = -0.2;
const BACK_TOP = CHAIR_GRIP.y - 0.04;
export const POST_X = CHAIR_W / 2 - 0.03;

const WOOD = '#B9814E';
const WOOD_DARK = '#8E5D35';
const PETALS = ['#F28AB0', '#FCD34D', '#FFFFFF', '#C38BE8', '#FF9F68'] as const;

/** Islita de pasto con una alfombra, flores, una botella de agua y la silla firme. */
export function buildChairScene(s: number): StageSet {
  const root = new THREE.Group();
  // El Valle del Movimiento de fondo: haces la rutina en la isla, no en el vacío.
  root.add(buildIslandScenery('movimiento', 4).root);
  const b = new BlockBatch({ jitter: 0.05, seed: 3 });
  // Alfombra delgada: la sombra suave de los pies queda encima.
  b.box(1.6, 0.004, 1.3, '#D9A066', 0.22, 0, -0.16);
  b.box(1.5, 0.007, 1.2, '#F6E6C4', 0.22, 0, -0.16);
  // Flores alrededor; las más lejanas llenan el encuadre alto de la pantalla completa.
  const flowers = [
    [-0.95, 0.75],
    [1.3, 0.7],
    [-0.9, -1.05],
    [1.25, -1.1],
    [0.95, 0.85],
    [-1.55, 0.2],
    [1.75, -0.2],
    [-1.35, 1.35],
    [1.6, 1.3],
    [0.3, 1.45],
  ] as const;
  flowers.forEach(([x, z], i) => {
    b.box(0.06, 0.06, 0.06, '#3E9B48', x, 0, z);
    b.box(0.08, 0.06, 0.08, PETALS[i % PETALS.length]!, x, 0.06, z);
  });
  // Arbustos detrás y a los costados.
  for (const [x, z, k] of [[-0.8, -1.05, 1], [1.7, -1.3, 0.8], [-1.9, -0.6, 0.7]] as const) {
    b.box(0.52 * k, 0.32 * k, 0.4 * k, '#4FA84A', x, 0, z);
    b.box(0.36 * k, 0.18 * k, 0.3 * k, '#5DBB55', x, 0.32 * k, z);
  }
  // Botella de agua junto a la silla: tomar agua también es parte de la rutina.
  b.box(0.075, 0.16, 0.075, '#8FD0FF', -0.45, 0, 0.18);
  b.box(0.045, 0.035, 0.045, '#1D4ED8', -0.45, 0.16, 0.18);
  root.add(b.build({ castShadow: false, receiveShadow: false }));

  const chair = new THREE.Group();
  chair.scale.setScalar(s);
  chair.add(buildChair().build({ castShadow: false, receiveShadow: false }));
  const shade = blobShadow(0.75);
  shade.position.z = -0.02;
  chair.add(shade);
  root.add(chair);
  return { root, ground: null };
}

/** Silla firme de madera, sin ruedas, con cojín y respaldo de barrotes (se ve a la persona detrás). */
export function buildChair(c = new BlockBatch({ jitter: 0.04, seed: 7 })): BlockBatch {
  const seatZ = -0.02;
  const seatD = 0.4;
  const legH = SEAT_HEIGHT - 0.04;
  for (const x of [-POST_X, POST_X]) {
    for (const z of [seatZ + seatD / 2 - 0.03, BACK_Z]) c.box(0.045, legH, 0.045, WOOD_DARK, x, 0, z);
    c.box(0.025, 0.025, seatD - 0.06, WOOD_DARK, x, 0.035, seatZ - 0.01); // travesaño
    c.box(0.045, BACK_TOP - legH, 0.045, WOOD, x, legH, BACK_Z); // poste del respaldo
  }
  c.box(CHAIR_W, 0.025, seatD, WOOD, 0, legH, seatZ);
  c.box(CHAIR_W - 0.05, 0.015, seatD - 0.05, '#E9724C', 0, legH + 0.025, seatZ + 0.005); // cojín
  c.box(CHAIR_W, 0.07, 0.05, WOOD, 0, BACK_TOP - 0.07, BACK_Z);
  c.box(CHAIR_W - 0.08, 0.045, 0.03, WOOD_DARK, 0, BACK_TOP - 0.2, BACK_Z);
  return c;
}

/** Largo del dibujo del camino: se repite y se corre bajo los pies sin que se note el salto. */
export const PATH_PATTERN = 3.6;

/** Pasto quieto y un camino de piedras con flores, arbustos y árboles que pasan. */
export function buildPathScene(): StageSet {
  const root = new THREE.Group();
  const still = new BlockBatch({ jitter: 0.03, seed: 5 });
  still.box(14, 0.2, 22, '#7CCB5B', 0, -0.2, -3);
  root.add(still.build({ castShadow: false, receiveShadow: false }));

  const rand = seeded(21);
  const decor: { x: number; z: number; kind: number; c: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    decor.push({ x: side * (0.6 + rand() * 1.4), z: rand() * PATH_PATTERN, kind: i < 8 ? 0 : 1, c: PETALS[i % PETALS.length]! });
  }
  decor.push({ x: -1.9 - rand() * 0.6, z: 0.6, kind: 2, c: '#3F9A45' }, { x: 2.1 + rand() * 0.5, z: 2.4, kind: 2, c: '#4FA84A' });

  const m = new BlockBatch({ jitter: 0.06, seed: 9 });
  for (let k = -4; k <= 2; k++) {
    const z0 = k * PATH_PATTERN;
    for (let i = 0; i < 8; i++) {
      const z = z0 + i * (PATH_PATTERN / 8);
      m.box(0.62, 0.008, 0.34, i % 2 ? '#D9CBB0' : '#CDBE9F', i % 2 ? 0.03 : -0.03, 0, z);
    }
    for (const d of decor) {
      const z = z0 + d.z;
      if (d.kind === 0) {
        m.box(0.05, 0.07, 0.05, '#3E9B48', d.x, 0, z);
        m.box(0.08, 0.06, 0.08, d.c, d.x, 0.07, z);
      } else if (d.kind === 1) {
        m.box(0.34, 0.2, 0.28, '#4FA84A', d.x, 0, z);
        m.box(0.22, 0.12, 0.2, '#5DBB55', d.x, 0.2, z);
      } else {
        m.box(0.14, 0.55, 0.14, '#8B5A33', d.x, 0, z);
        m.box(0.7, 0.5, 0.7, d.c, d.x, 0.55, z);
        m.box(0.45, 0.3, 0.45, '#5DBB55', d.x, 1.05, z);
      }
    }
  }
  const ground = new THREE.Group();
  ground.add(m.build({ castShadow: false, receiveShadow: false }));
  root.add(ground);
  return { root, ground };
}
