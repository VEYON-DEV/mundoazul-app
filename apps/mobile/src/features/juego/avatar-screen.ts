import { useMemo } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import * as THREE from 'three';
import type { World } from '../../world/build-world';
import { PLAYER_NAME } from '../../world/player';

/*
 * Dónde está tu personaje en la pantalla de las islas, cuadro a cuadro: de sus
 * pies a la marca que flota sobre su cabeza. Lo usa el globo de lo que te dice
 * para no taparlo.
 */

/** De los pies a la punta de la marca, en metros de la isla. */
const TALL = 3.75;
/** Medio ancho, con su sombra en el suelo. */
const HALF = 0.8;
/** Cuadros entre una búsqueda y otra si todavía no está en la escena. */
const RETRY = 30;

/** x0, y0, x1, y1 y 1 si se ve (vacío si no está en cuadro). */
export type AvatarBox = number[];

const shown = (o: THREE.Object3D | null): boolean => {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
};

/** Proyecta a tu personaje; `project` se llama en cada cuadro del mundo. */
export function useAvatarScreen(world: World) {
  const box = useSharedValue<AvatarBox>([]);
  const project = useMemo(() => {
    const feet = new THREE.Vector3();
    const top = new THREE.Vector3();
    const scale = new THREE.Vector3();
    let node: THREE.Object3D | null = null;
    let wait = 0;
    let last: AvatarBox = [];
    return (camera: THREE.Camera, size: { width: number; height: number }) => {
      // Al cambiar de ropa se arma otro: se vuelve a buscar cuando el de antes salió de la escena.
      if (!node?.parent) {
        node = null;
        if (wait-- <= 0) {
          node = world.root.getObjectByName(PLAYER_NAME) ?? null;
          wait = node ? 0 : RETRY;
        }
      }
      let next: AvatarBox = [];
      if (node?.parent && shown(node)) {
        camera.updateMatrixWorld();
        node.getWorldPosition(feet);
        node.parent.getWorldScale(scale);
        top.copy(feet).setY(feet.y + TALL * scale.y);
        feet.project(camera);
        top.project(camera);
        if (feet.z < 1 && top.z < 1) {
          const x = (feet.x + 1) * 0.5 * size.width;
          const y1 = (1 - feet.y) * 0.5 * size.height;
          const y0 = (1 - top.y) * 0.5 * size.height;
          const half = ((y1 - y0) * HALF) / TALL;
          next = [x - half, y0, x + half, y1, 1];
        }
      }
      // Solo cruza al hilo de la interfaz si algo se movió.
      if (next.length === last.length && next.every((n, i) => Math.abs(n - last[i]!) < 0.75)) return;
      last = next;
      box.value = next;
    };
  }, [world, box]);
  return { box, project };
}
