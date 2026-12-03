import * as THREE from 'three';
import type { World } from './build-world';
import type { WorldController } from './controller';
import { FOG_FAR, FOG_NEAR } from './world-light';
import { keyWorldShaders } from './world-shader-keys';

/*
 * Cómo se dibuja el mundo, igual en la app (WorldCanvas) y en la vista previa
 * de desarrollo: la cámara, el tono de color, la niebla y el paso de cada
 * cuadro. Sin React: lo usa cualquier lienzo que dibuje un `World`.
 */

/** Cámara del mundo (la apertura la ajusta el controlador según la pantalla). */
export const WORLD_CAMERA = { fov: 52, near: 0.1, far: 600 } as const;

/** La hora como la ve el mundo: 0 = día, 1 = noche; `dusk` es la luz dorada de la tarde. */
export interface WorldHour {
  night: number;
  dusk: number;
}

/** Niebla del mundo: casi nada sobre la isla que miras; lo lejano se funde con el horizonte. */
export function createWorldFog(world: World): THREE.Fog {
  return new THREE.Fog(world.fog.clone(), FOG_NEAR, FOG_FAR);
}

/** Deja la escena y el renderer como los espera el mundo: el cielo es una cúpula y la niebla toma el color del horizonte. */
export function prepareWorldScene(scene: THREE.Scene, gl: THREE.WebGLRenderer, fog: THREE.Fog) {
  keyWorldShaders();
  scene.background = null;
  scene.fog = fog;
  gl.toneMapping = THREE.NeutralToneMapping;
}

/**
 * El paso de cada cuadro: mueve la cámara, anima el mundo con la hora y ajusta
 * niebla y exposición. Devuelve una función que guarda su propio reloj.
 */
export function worldStepper(world: World, controller: WorldController, fog: THREE.Fog) {
  let elapsed = 0;
  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  return (camera: THREE.PerspectiveCamera, gl: Pick<THREE.WebGLRenderer, 'toneMappingExposure'>, rawDt: number, hour: WorldHour) => {
    const dt = Math.min(rawDt, 0.05);
    elapsed += dt;
    controller.frame(camera, rawDt);
    // Lo que ve la cámara en este cuadro (aún no la actualizó el render): decide qué islas se dibujan.
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ui = controller.ui;
    world.update(dt, elapsed, {
      night: hour.night,
      dusk: hour.dusk,
      target: controller.target,
      camera: camera.position,
      inside: ui.mode === 'dentro',
      focus: ui.index,
      station: ui.station,
      frustum,
    });
    fog.color.copy(world.fog);
    gl.toneMappingExposure = world.exposure.value;
  };
}
