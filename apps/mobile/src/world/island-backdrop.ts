import { type IslandId, ISLANDS } from '@mundoazul/shared';
import * as THREE from 'three';
import { disposeOwned } from './blocks';
import { BUILDERS } from './islands';
import { Kit, VIEW } from './kit';
import { keyWorldShaders } from './world-shader-keys';

/** La isla de fondo y dónde se para tu personaje en ella (local a `root`). */
export interface IslandBackdrop {
  root: THREE.Group;
  spot: THREE.Vector3;
  dispose(): void;
}

/**
 * Arma una isla con los mismos constructores del mundo, para usarla de fondo
 * detrás de tu personaje (editor). Sin vecinos ni animaciones: solo el lugar.
 * El personaje se para donde camina al entrar a esa isla.
 */
export function buildIslandBackdrop(id: IslandId): IslandBackdrop {
  keyWorldShaders();
  const meta = ISLANDS.find((i) => i.id === id) ?? ISLANDS[0]!;
  const index = ISLANDS.indexOf(meta);
  const size = meta.home ? 38 : 30;
  const root = new THREE.Group();
  const kit = new Kit(root, size, { seed: index * 17 + 5, color: meta.color, ...(meta.home ? { home: true } : {}) });
  const layout = BUILDERS[meta.id](kit);
  kit.finish();
  kit.crowd.visible = false;
  const [x, z] = (meta.home ? layout.route[0] : layout.route.at(-1)) ?? [0, 0];
  let disposed = false;
  return {
    root,
    spot: new THREE.Vector3(x, 0, z),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      disposeOwned(root);
    },
  };
}

/**
 * Islas que, vistas como al entrar, dejan algo entre la cámara y tu personaje
 * cuando la cámara se aleja (el reloj de arena del Tiempo, un árbol en
 * Conocimiento): se giran un poco para que quede de fondo un lugar
 * reconocible y nada delante. Lo comprueba `island-backdrop.test.ts`.
 */
const TURN: Partial<Record<IslandId, number>> = { tiempo: Math.PI / 2, conocimiento: Math.PI / 6 };

/**
 * La isla lista para ponerla detrás de tu personaje: girada para verse como al
 * entrar a ella y unos pasos más atrás de su sitio, para que lo de la isla quede
 * de fondo y no encima. Tu personaje va en el origen.
 */
export function buildIslandScenery(id: IslandId, back = 3.5): { root: THREE.Group; dispose(): void } {
  const island = buildIslandBackdrop(id);
  const pivot = new THREE.Group();
  island.root.position.set(-island.spot.x, 0, -island.spot.z);
  pivot.rotation.y = -Math.atan2(VIEW.x, VIEW.z) + (TURN[id] ?? 0);
  pivot.position.z = -back;
  pivot.add(island.root);
  return { root: pivot, dispose: island.dispose };
}
