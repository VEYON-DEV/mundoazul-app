import { DEFAULT_AVATAR } from '@mundoazul/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildWorld, type IslandRuntime } from '../src/world/build-world';
import { WorldController } from '../src/world/controller';
import { fovFor, greetSpot, shotPose } from '../src/world/world-camera';
import { createWorldFog, worldStepper } from '../src/world/world-render';

// La cámara del mundo con la geometría real de cada isla: amplia y con profundidad,
// con tu personaje a la vista y sin islas que aparezcan o desaparezcan en cuadro.
const PORTRAIT = 390 / 844;
const LANDSCAPE = 844 / 390;
/** Tu personaje mide 1,72 m en el mundo: puntos de los pies a la cabeza. */
const BODY_HEIGHTS = [0.15, 0.5, 0.85, 1.2, 1.55];

const world = buildWorld({}, DEFAULT_AVATAR);
const open = world.islands.filter((i) => i.state !== 'dormida');
/** Los siete mundos despiertos (en la cuenta real Vínculos puede estar abierta). */
const SEVEN = ['ciudad', 'movimiento', 'mente', 'digital', 'tiempo', 'vida', 'vinculos'] as const;
const awake = buildWorld(Object.fromEntries(SEVEN.map((id) => [id, 'abierta'])), DEFAULT_AVATAR);
/** Franja de la pantalla vertical que no tapan la cabecera ni la tarjeta de abajo (−1 abajo, 1 arriba). */
const BAND = { top: 0.64, bottom: -0.48 };
/** Lo que cada isla tiene armado (antes de que tu personaje camine por ellas). */
const extents = world.islands.map((i) => new THREE.Box3().setFromObject(i.group));
const pose = { t: new THREE.Vector3(), p: new THREE.Vector3() };
const camera = new THREE.PerspectiveCamera(46, PORTRAIT, 0.1, 600);
const ray = new THREE.Raycaster();

function place(aspect: number) {
  camera.fov = fovFor(aspect);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  camera.position.copy(pose.p);
  camera.lookAt(pose.t);
  camera.updateMatrixWorld();
}

/** Como en cada cuadro de la app: solo la isla mirada (y sus vecinas) quedan a la vista. */
function look(w: typeof world, index: number, inside: boolean) {
  w.update(0.016, 1, { night: 0, dusk: 0, target: pose.t, camera: pose.p, inside, focus: index, station: null });
  w.root.updateMatrixWorld();
}

/** Qué parte del suelo de la isla (grilla de 11 × 11) cae en la franja libre y cuánta queda fuera de la pantalla. */
function islandShare(isl: IslandRuntime): { inBand: number; beyond: number } {
  const h = isl.size / 2;
  let inBand = 0;
  let beyond = 0;
  for (let i = 0; i <= 10; i++) {
    for (let j = 0; j <= 10; j++) {
      const q = screen(new THREE.Vector3(-h + (i / 10) * isl.size, 0, -h + (j / 10) * isl.size).add(isl.center));
      if (Math.abs(q.x) <= 1 && q.y > BAND.bottom && q.y < BAND.top && q.z < 1) inBand++;
      if (Math.abs(q.x) > 1 || q.y < -1 || q.z > 1) beyond++;
    }
  }
  return { inBand: inBand / 121, beyond: beyond / 121 };
}

const screen = (p: THREE.Vector3) => p.clone().project(camera);
const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));

/** Puntos que algo de la isla tapa desde la cámara (lo que está a menos de `near` del punto no cuenta). */
function hidden(isl: IslandRuntime, points: THREE.Vector3[], near = 0.7): number {
  return points.filter((to) => {
    const d = to.clone().sub(camera.position);
    ray.set(camera.position, d.clone().normalize());
    ray.far = d.length() - near;
    return ray.intersectObject(isl.group, true).some((h) => shown(h.object));
  }).length;
}

/** Tu personaje parado en `at`: pies a cabeza, al centro y a los lados. */
function body(at: THREE.Vector3): THREE.Vector3[] {
  const side = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
  return BODY_HEIGHTS.flatMap((h) => [-0.25, 0, 0.25].map((s) => at.clone().addScaledVector(side, s).setY(h)));
}

/** Dónde queda el horizonte en pantalla (−1 abajo, 1 arriba). */
function horizonY(): number {
  const ahead = new THREE.Vector3();
  camera.getWorldDirection(ahead).setY(0).normalize();
  return screen(camera.position.clone().addScaledVector(ahead, 400).setY(-3)).y;
}

describe('carrusel de islas amplio y con profundidad', () => {
  it('se ve la mayor parte de cada isla, tu personaje reconocible sobre la tarjeta y el horizonte arriba', () => {
    for (const isl of awake.islands.slice(0, 7)) {
      for (const aspect of [PORTRAIT, LANDSCAPE]) {
        shotPose(pose, isl, 'carrusel', aspect);
        place(aspect);
        const vertical = aspect < 1;
        const greet = greetSpot(new THREE.Vector3(), isl);
        const feet = screen(greet);
        const head = screen(greet.clone().setY(1.72));
        const id = `${isl.meta.id} ${vertical ? 'vertical' : 'horizontal'}`;
        // Entre la cabecera y la tarjeta de abajo, y sin salirse de lado. En vertical, en las islas
        // con portal, va a la derecha junto al portal para que la isla quede al centro.
        const beside = Boolean(isl.portal) && vertical;
        const placed = beside ? feet.x > 0.3 && feet.x < 0.75 : Math.abs(feet.x) < 0.6;
        // (La app va en vertical; en horizontal, la vista de escritorio, basta con que quede sobre la tarjeta.)
        const standing = vertical ? feet.y > BAND.bottom && head.y < BAND.top : feet.y > -0.75 && head.y < 0.25;
        expect({ id, standing, placed }).toEqual({ id, standing: true, placed: true });
        // Reconocible aunque la toma sea amplia (fracción del alto de la pantalla). En la vista que la
        // persona eligió en el celular su personaje mide ~4,4 % del alto: no menos de 4 % (~34 px en 844).
        expect({ id, tall: (head.y - feet.y) / 2 > (vertical ? 0.04 : 0.1) }).toEqual({ id, tall: true });
        // Lo propio de cada isla a la vista: su corazón y, junto a tu personaje, el portal.
        const heart = screen(isl.heart.clone().add(isl.center));
        const portal = isl.portal ? screen(new THREE.Box3().setFromObject(isl.portal).getCenter(new THREE.Vector3())) : null;
        const inView = (v: THREE.Vector3) => Math.abs(v.x) < 0.95 && v.y > BAND.bottom && v.y < BAND.top;
        expect({ id, heart: inView(heart), portal: portal ? Math.abs(portal.x) < 1.1 && Math.abs(portal.y) < 1 : true }).toEqual({ id, heart: true, portal: true });
        // Amplia: buena parte de la isla entre la cabecera y la tarjeta (tu ciudad mide 38 m y tiene su lago al frente).
        const { inBand, beyond } = islandShare(isl);
        const wide = isl.meta.home ? 0.15 : vertical ? 0.42 : 0.6;
        expect({ id, wide: inBand >= wide }).toEqual({ id, wide: true });
        // Con profundidad, no un tablero: la cámara sigue baja y la isla se pierde más allá de los bordes.
        if (vertical) expect({ id, depth: beyond >= 0.25 }).toEqual({ id, depth: true });
        // Con cielo arriba: el horizonte se ve.
        expect({ id, horizon: horizonY() > 0.4 && horizonY() < (vertical ? 0.95 : 1) }).toEqual({ id, horizon: true });
        look(awake, awake.islands.indexOf(isl), false);
        expect({ id, hidden: hidden(isl, body(greet)) }).toEqual({ id, hidden: 0 });
      }
    }
  });

  it('una isla dormida se ve con sus nubes encima, sin que la cámara quede dentro de ellas', () => {
    const sleeping = world.islands.filter((i) => i.state === 'dormida');
    expect(sleeping.length).toBeGreaterThan(0);
    for (const isl of sleeping) {
      for (const aspect of [PORTRAIT, LANDSCAPE]) {
        shotPose(pose, isl, 'carrusel', aspect);
        place(aspect);
        look(world, world.islands.indexOf(isl), false);
        let nearest = Infinity;
        for (let y = -0.9; y <= 0.9; y += 0.15) {
          for (let x = -0.9; x <= 0.9; x += 0.15) {
            ray.setFromCamera(new THREE.Vector2(x, y), camera);
            ray.far = Infinity;
            const hit = ray.intersectObject(isl.group, true).find((h) => shown(h.object));
            if (hit) nearest = Math.min(nearest, hit.distance);
          }
        }
        // Nada de la isla (ni sus nubes) a menos de 12 m: no hay pantalla blanca.
        expect({ id: isl.meta.id, aspect, near: nearest < 12 }).toEqual({ id: isl.meta.id, aspect, near: false });
        expect(horizonY()).toBeGreaterThan(0.2);
        expect(horizonY()).toBeLessThan(0.95);
      }
    }
  });

  it('las islas que entran en cuadro se dibujan, también a mitad del salto de una isla a otra', () => {
    // El mismo paso de cuadro que la app (WorldCanvas): mueve la cámara y decide qué se dibuja.
    const controller = new WorldController(world.islands, () => false);
    const step = worldStepper(world, controller, createWorldFog(world));
    const gl = { toneMappingExposure: 1 };
    const frustum = new THREE.Frustum();
    const check = (label: string) => {
      frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const [i, isl] of world.islands.entries()) {
        if (!frustum.intersectsBox(extents[i]!)) continue;
        expect({ label, island: isl.meta.id, visible: isl.group.visible }).toEqual({ label, island: isl.meta.id, visible: true });
      }
    };
    for (const aspect of [PORTRAIT, LANDSCAPE]) {
      controller.setAspect(aspect);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      for (let i = 0; i < world.islands.length; i++) {
        const from = controller.position.y;
        controller.go(i);
        let middle = 0;
        for (let f = 1; f <= 70; f++) {
          step(camera, gl, 1 / 60, { night: 0, dusk: 0 });
          if (f === 30) middle = camera.position.y;
          if (f % 10 === 5) check(`hacia ${i} cuadro ${f}`);
        }
        check(`en ${i}`);
        // De una isla a otra la cámara salta por encima del mar, lejos de los bordes de las islas.
        if (i > 0) expect(middle - (from + camera.position.y) / 2).toBeGreaterThan(2);
      }
    }
  });
});

describe('dentro de una isla', () => {
  it('nada tapa a tu personaje ni la marca de la estación elegida, y se ve el cielo', () => {
    for (const isl of open) {
      for (const aspect of [PORTRAIT, LANDSCAPE]) {
        isl.stations.forEach((st, s) => {
          shotPose(pose, isl, 'estacion', aspect, 0, s);
          place(aspect);
          look(world, world.islands.indexOf(isl), true);
          const id = `${isl.meta.id}/${st.activity} ${aspect < 1 ? 'vertical' : 'horizontal'}`;
          // Donde se para tu personaje: el punto que encuadra la cámara está entre él y la estación.
          const spot = st.focus.clone().multiplyScalar(2).sub(st.pin).setY(0);
          const pin = screen(st.pin);
          const feet = screen(spot);
          expect({ id, hidden: hidden(isl, body(spot)), pin: hidden(isl, [st.pin], 0.5) }).toEqual({ id, hidden: 0, pin: 0 });
          expect({ id, pinOnScreen: Math.abs(pin.x) < 0.95 && pin.y < 0.85 && pin.y > -0.5, feetOnScreen: Math.abs(feet.x) < 0.95 && feet.y > -0.8 }).toEqual({ id, pinOnScreen: true, feetOnScreen: true });
          if (aspect < 1) expect({ id, sky: horizonY() < 1 }).toEqual({ id, sky: true });
        });
      }
    }
  });
});

describe('dentro de tu ciudad', () => {
  it('se ven tu casa y tu personaje paseando delante, sobre la barra de abajo', () => {
    const home = world.islands.find((i) => i.meta.home)!;
    shotPose(pose, home, 'corazon', PORTRAIT);
    place(PORTRAIT);
    // El punto medio de su paseo (los extremos quedan a un metro y algo) sobre el 80 % de la pantalla.
    expect(screen(greetSpot(new THREE.Vector3(), home)).y).toBeGreaterThan(-0.6);
    const house = screen(home.heart.clone().add(home.center));
    expect(Math.abs(house.x) < 0.9 && house.y > -0.3 && house.y < 0.7).toBe(true);
  });
});

describe('controles de la cámara', () => {
  async function enter(controller: WorldController, index: number) {
    controller.go(index);
    expect(controller.enter()).toBe(true);
    await new Promise((done) => setTimeout(done, 340));
    expect(controller.ui.mode).toBe('dentro');
  }

  it('con movimiento reducido todo es un corte: sin vuelos ni vaivén', async () => {
    const controller = new WorldController(world.islands, () => true);
    controller.setAspect(PORTRAIT);
    controller.go(3);
    shotPose(pose, world.islands[3]!, 'carrusel', PORTRAIT);
    expect(controller.position.distanceTo(pose.p)).toBeLessThan(1e-6);
    for (let f = 0; f < 120; f++) controller.frame(camera, 1 / 30);
    expect(controller.position.distanceTo(pose.p)).toBeLessThan(1e-6);
    await enter(controller, 3);
    for (let f = 0; f < 120; f++) controller.frame(camera, 1 / 30);
    shotPose(pose, world.islands[3]!, 'estacion', PORTRAIT, 0, controller.ui.station);
    expect(controller.position.distanceTo(pose.p)).toBeLessThan(1e-3);
  });

  it('elegir estaciones solo mueve la cámara: no cambia de isla ni de modo, y arrastrar se queda en su arco', async () => {
    const controller = new WorldController(world.islands, () => true);
    controller.setAspect(PORTRAIT);
    await enter(controller, 2);
    const seen: string[] = [];
    controller.subscribe((s) => seen.push(`${s.mode}:${s.index}:${s.busy}`));
    controller.step(1);
    controller.select(0);
    controller.step(-1);
    expect(new Set(seen)).toEqual(new Set(['dentro:2:false']));
    for (let n = 0; n < 50; n++) controller.drag(-200);
    controller.frame(camera, 1);
    shotPose(pose, world.islands[2]!, 'estacion', PORTRAIT, 0, controller.ui.station);
    const front = pose.p.clone();
    const flat = (v: THREE.Vector3) => new THREE.Vector3(v.x - pose.t.x, 0, v.z - pose.t.z);
    // Gira alrededor de lo que encuadra hasta su tope (1,2 rad), nunca hasta ver la estación por detrás.
    expect(flat(controller.position).angleTo(flat(front))).toBeCloseTo(1.2, 3);
    expect(controller.ui.adjusted).toBe(true);
  });
});
