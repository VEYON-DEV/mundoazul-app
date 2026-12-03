import { DEFAULT_AVATAR } from '@mundoazul/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildWorld, type IslandRuntime } from '../src/world/build-world';
import { WorldController } from '../src/world/controller';
import { LIGHT_MATERIAL } from '../src/world/kit';
import { elevFor, fovFor, nearFor, type Shot, shotPose, VIEW_LIMITS } from '../src/world/world-camera';
import { snapToTexels } from '../src/world/world-light';
import { WORLD_CAMERA } from '../src/world/world-render';

// Acercar, alejar y girar con dos dedos sobre la geometría real de los siete mundos:
// siempre dentro de sus límites, sin que el plano cercano corte nada y con margen de
// profundidad aun con los 16 bits que pide expo-gl en Android (el Samsung da 24).
const PORTRAIT = 390 / 844;
const SEVEN = ['ciudad', 'movimiento', 'mente', 'digital', 'tiempo', 'vida', 'vinculos'] as const;
const world = buildWorld(Object.fromEntries(SEVEN.map((id) => [id, 'abierta'])), DEFAULT_AVATAR);
const islands = world.islands.slice(0, 7);
const pose = { t: new THREE.Vector3(), p: new THREE.Vector3() };
const camera = new THREE.PerspectiveCamera(fovFor(PORTRAIT), PORTRAIT, 0.1, WORLD_CAMERA.far);
const ray = new THREE.Raycaster();
const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));

function place(near: number) {
  camera.near = near;
  camera.updateProjectionMatrix();
  camera.position.copy(pose.p);
  camera.lookAt(pose.t);
  camera.updateMatrixWorld();
}

/** Lo más cerca de la cámara que algo de la isla aparece en pantalla (grilla de rayos). */
function nearestVisible(isl: IslandRuntime): number {
  let nearest = Infinity;
  for (let y = -1; y <= 1.001; y += 0.2) {
    for (let x = -1; x <= 1.001; x += 0.2) {
      ray.setFromCamera(new THREE.Vector2(x, y), camera);
      ray.near = 0;
      ray.far = 60;
      const hit = ray.intersectObject(isl.group, true).find((h) => shown(h.object));
      if (hit) nearest = Math.min(nearest, hit.distance);
    }
  }
  return nearest;
}

/** Cuánto mide un escalón del buffer de profundidad de 16 bits (lo que pide expo-gl: margen conservador) a la distancia `z`. */
const depthStep = (z: number, near: number, far: number) => (z * z * (far - near)) / (far * near * 65536);

/** Las tomas de una isla: el carrusel y, dentro, cada estación (o su corazón si no tiene). */
function shots(isl: IslandRuntime): [Shot, number | null][] {
  const inside: [Shot, number | null][] = isl.stations.length ? isl.stations.map((_, i) => ['estacion', i]) : [['corazon', null]];
  return [['carrusel', null], ...inside];
}

describe('plano cercano y precisión de profundidad', () => {
  it('a cualquier zoom y giro nada visible queda más cerca que el plano cercano, y las capas de 1,5 cm no se confunden aun con 16 bits', () => {
    const [zMin, zMax] = VIEW_LIMITS.zoom;
    for (const isl of islands) {
      const index = world.islands.indexOf(isl);
      for (const [shot, station] of shots(isl)) {
        const yawMax = shot === 'carrusel' ? VIEW_LIMITS.yaw.carrusel : VIEW_LIMITS.yaw.dentro;
        for (const [zoom, yaw] of [[1, 0], [zMin, 0], [zMax, 0], [1, yawMax], [1, -yawMax], [zMin, yawMax], [zMin, -yawMax]] as const) {
          shotPose(pose, isl, shot, PORTRAIT, yaw, station, zoom);
          const distance = pose.p.distanceTo(pose.t);
          const near = nearFor(distance);
          place(near);
          world.update(0.016, 1, { night: 0, dusk: 0, target: pose.t, camera: pose.p, inside: shot !== 'carrusel', focus: index, station });
          world.root.updateMatrixWorld();
          const id = `${isl.meta.id} ${shot}${station ?? ''} zoom ${zoom} giro ${yaw}`;
          expect({ id, clipped: nearestVisible(isl) < near * 1.1 }).toEqual({ id, clipped: false });
          // Ventana encendida sobre la apagada, mosaicos y letreros (capas de 1,5 cm): a la distancia de lo que se mira,
          // el escalón no pasa de la mitad de la capa más fina.
          expect({ id, step: depthStep(distance, near, WORLD_CAMERA.far) < 0.0075 }).toEqual({ id, step: true });
        }
      }
    }
  }, 180_000);

  it('las piezas encendidas no llevan desplazamiento de profundidad', () => {
    // En el celular (Samsung, profundidad de 24 bits) un desplazamiento en LIGHT_MATERIAL subía el tablero
    // de «Viajar» por delante de sus letras y su franja, que están 3,5 cm delante (probe-home.png).
    expect(LIGHT_MATERIAL.polygonOffset).toBe(false);
  });

  it('la sombra se mueve de a un píxel de su mapa: la cámara puede mecerse sin que tiemblen sus bordes', () => {
    const sun = new THREE.Vector3(0.5, 0.6, 0.62).normalize();
    const texel = 0.05;
    const from = new THREE.Vector3(3.01, 0, 7.02);
    const snapped = snapToTexels(from.clone(), sun, texel);
    // Solo se corre sobre el plano de la sombra, menos de un píxel.
    expect(Math.abs(snapped.clone().sub(from).dot(sun))).toBeLessThan(1e-9);
    expect(snapped.distanceTo(from)).toBeLessThan(texel);
    // Ya en la grilla, un vaivén de menos de medio píxel no la mueve; uno de un píxel la corre justo uno.
    const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sun).normalize();
    for (const k of [-0.4, -0.1, 0.2, 0.45]) expect(snapToTexels(snapped.clone().addScaledVector(side, k * texel), sun, texel).distanceTo(snapped)).toBeLessThan(1e-9);
    expect(snapToTexels(snapped.clone().addScaledVector(side, texel), sun, texel).distanceTo(snapped)).toBeCloseTo(texel, 9);
  });
});

describe('dos dedos: acercar, alejar y girar', () => {
  const settle = (c: WorldController, frames = 240) => {
    for (let f = 0; f < frames; f++) c.frame(camera, 1 / 60);
  };

  it('la pinza y el giro no pasan de sus límites de distancia, elevación y giro', () => {
    const controller = new WorldController(world.islands, () => true);
    controller.setAspect(PORTRAIT);
    controller.go(2);
    const at = (zoom: number) => shotPose(pose, world.islands[2]!, 'carrusel', PORTRAIT, 0, null, zoom).p.clone();
    controller.pinch(1000);
    settle(controller, 2);
    expect(controller.position.distanceTo(at(VIEW_LIMITS.zoom[0]))).toBeLessThan(1e-3);
    controller.pinch(0.0001);
    settle(controller, 2);
    expect(controller.position.distanceTo(at(VIEW_LIMITS.zoom[1]))).toBeLessThan(1e-3);
    // La toma inicial ya es amplia: se puede acercar a menos de la mitad y alejar un poco más.
    const span = (p: THREE.Vector3) => p.distanceTo(world.islands[2]!.greet);
    expect(span(at(VIEW_LIMITS.zoom[0])) / span(at(1))).toBeLessThan(0.5);
    expect(span(at(VIEW_LIMITS.zoom[1])) / span(at(1))).toBeGreaterThan(1.2);
    const to = controller.position.clone().sub(controller.target);
    const elev = THREE.MathUtils.radToDeg(Math.asin(to.y / to.length()));
    expect(elev).toBeGreaterThanOrEqual(VIEW_LIMITS.elev[0] - 1e-6);
    expect(elev).toBeLessThanOrEqual(VIEW_LIMITS.elev[1] + 1e-6);
    // La elevación de cualquier toma queda en sus límites.
    for (const z of [0, 0.4, 1, 1.3, 9]) {
      expect(elevFor(30, z)).toBeGreaterThanOrEqual(VIEW_LIMITS.elev[0]);
      expect(elevFor(30, z)).toBeLessThanOrEqual(VIEW_LIMITS.elev[1]);
    }
    for (let n = 0; n < 40; n++) controller.twist(0.5);
    settle(controller, 2);
    shotPose(pose, world.islands[2]!, 'carrusel', PORTRAIT, VIEW_LIMITS.yaw.carrusel, null, VIEW_LIMITS.zoom[1]);
    expect(controller.position.distanceTo(pose.p)).toBeLessThan(1e-3);
    // Números rotos del sistema (NaN, infinito, escala ≤ 0) no mueven nada.
    const before = controller.position.clone();
    controller.pinch(Number.NaN);
    controller.pinch(0);
    controller.twist(Number.POSITIVE_INFINITY);
    settle(controller, 2);
    expect(controller.position.distanceTo(before)).toBeLessThan(1e-9);
  });

  it('girar en el sentido del reloj hace girar la isla igual, como un plato bajo los dedos', () => {
    const controller = new WorldController(world.islands, () => true);
    controller.setAspect(PORTRAIT);
    controller.go(1);
    settle(controller, 2);
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    const east = controller.target.clone().setY(0).addScaledVector(right, 4);
    const before = east.clone().project(camera).y;
    controller.twist(0.3);
    settle(controller, 2);
    camera.updateMatrixWorld();
    // El lado derecho del plato baja hacia la persona.
    expect(east.clone().project(camera).y).toBeLessThan(before);
  });

  it('lo ajustado se queda quieto (sin vaivén) hasta volver al encuadre inicial o ir a otro lugar', () => {
    const controller = new WorldController(world.islands, () => false);
    controller.setAspect(PORTRAIT);
    controller.go(1);
    settle(controller, 120);
    const swaying = controller.position.clone();
    settle(controller, 600);
    // Sin tocar nada, el vaivén mueve la cámara.
    expect(controller.position.distanceTo(swaying)).toBeGreaterThan(0.01);
    controller.pinch(1.3);
    controller.twist(-0.2);
    expect(controller.ui.adjusted).toBe(true);
    settle(controller, 240);
    const held = controller.position.clone();
    settle(controller, 1200);
    expect(controller.position.distanceTo(held)).toBeLessThan(1e-4);
    // Volver al encuadre inicial: el vaivén retoma.
    controller.resetView();
    expect(controller.ui.adjusted).toBe(false);
    settle(controller, 240);
    const resumed = controller.position.clone();
    settle(controller, 600);
    expect(controller.position.distanceTo(resumed)).toBeGreaterThan(0.01);
    // Ir a otra isla también vuelve al encuadre inicial.
    controller.pinch(0.7);
    controller.go(2);
    expect(controller.ui.adjusted).toBe(false);
  });

  it('volver al encuadre inicial deja la toma exacta de antes de tocar nada', () => {
    const controller = new WorldController(world.islands, () => true);
    controller.setAspect(PORTRAIT);
    controller.go(4);
    controller.pinch(0.6);
    controller.twist(0.4);
    settle(controller, 2);
    controller.resetView();
    settle(controller, 2);
    shotPose(pose, world.islands[4]!, 'carrusel', PORTRAIT);
    expect(controller.position.distanceTo(pose.p)).toBeLessThan(1e-6);
  });
});
