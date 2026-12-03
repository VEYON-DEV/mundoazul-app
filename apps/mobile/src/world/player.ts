import type { AvatarConfig } from '@mundoazul/shared';
import * as THREE from 'three';
import { disposeObject } from './blocks';
import type { IslandRuntime } from './build-world';
import { lerpAngle, makeLoop, type Pt, walk, type Walker } from './kit';
import { buildPerson } from './person';
import { type Activity, PersonAnimator } from './person-anim';
import { type Trail, trailPath } from './trail';

/*
 * Tu personaje en el mundo. En tu ciudad pasea frente a tu casa; en las islas
 * te espera junto al portal y, al entrar, camina por los caminos de la isla
 * hasta la estación que elegiste (o hasta su sitio si no elegiste ninguna).
 * Una flecha dorada encima dice cuál eres tú.
 */

export interface PlayerPlace {
  isl: IslandRuntime;
  /** Tu ciudad: su paseo. */
  loop?: readonly Pt[];
  /** Isla temática: caminos desde el portal hasta cada estación. */
  trail?: Trail;
}

export interface PlayerEnv {
  /** Isla que se está mirando. */
  focus: number;
  inside: boolean;
  /** Estación elegida en esa isla. */
  station: number | null;
  camera: THREE.Vector3;
}

/** Paso tranquilo; si el camino es largo, apura el paso para no hacer esperar. */
const WALK = 2.2;
const HURRY = 4;
const REACHED = 0.08;

/** Nombre de tu personaje en la escena: la pantalla lo busca para no taparlo con sus globos. */
export const PLAYER_NAME = 'tu-personaje';

export function createPlayer(places: PlayerPlace[], initial: AvatarConfig) {
  const home = places.find((p) => p.loop) ?? places[0]!;
  const homeLoop = makeLoop(home.loop ?? []);
  const marker = new THREE.Group();
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 0.75, 4),
    new THREE.MeshLambertMaterial({ color: 0xffc21a, emissive: 0xff9d00, emissiveIntensity: 0.9 }),
  );
  cone.rotation.x = Math.PI;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.78, 32),
    new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  marker.add(cone, ring);

  const toNext = new THREE.Vector3();
  let walker: Walker | null = null;
  let here: PlayerPlace | null = null;
  let strolled = 0;
  /** Último punto del camino al que llegó, los que le faltan y adónde va. */
  let at = 0;
  let queue: number[] = [];
  let goal = 0;

  function setConfig(cfg: AvatarConfig) {
    const prev = walker;
    const parent = prev?.rig.root.parent ?? home.isl.group;
    const rig = buildPerson(cfg);
    rig.root.scale.multiplyScalar(1.3);
    rig.root.name = PLAYER_NAME;
    if (prev) {
      rig.root.position.copy(prev.rig.root.position);
      rig.root.rotation.copy(prev.rig.root.rotation);
      parent.remove(prev.rig.root);
      disposeObject(prev.rig.root);
    }
    parent.add(rig.root);
    const anim = new PersonAnimator(rig, { activity: 'walk', seed: 99 });
    walker = { rig, anim, loop: homeLoop, v: 0.55, s: prev?.s ?? 0, ang: prev?.ang ?? 0 };
  }

  /** Llega a otra isla: aparece junto al portal (o en su paseo, si es tu ciudad). */
  function arrive(place: PlayerPlace, w: Walker) {
    place.isl.group.add(w.rig.root, marker);
    here = place;
    at = 0;
    queue = [];
    goal = 0;
    if (place.trail) w.rig.root.position.set(place.trail.pts[0]![0], 0, place.trail.pts[0]![1]);
    else walk(w, 0);
  }

  /** Cambia de destino: si ya iba hacia el primer punto del camino nuevo sigue, si no vuelve sobre sus pasos. */
  function headTo(trail: Trail, target: number) {
    if (target === goal) return;
    goal = target;
    const path = trailPath(trail, at, target);
    queue = queue.length === 0 || path[1] === queue[0] ? path.slice(1) : path;
  }

  /** Lo que le falta por caminar (para saber si apurar el paso). */
  function remaining(trail: Trail, from: THREE.Vector3) {
    let d = 0;
    let [px, pz] = [from.x, from.z];
    for (const n of queue) {
      const [x, z] = trail.pts[n]!;
      d += Math.hypot(x - px, z - pz);
      [px, pz] = [x, z];
    }
    return d;
  }

  function idle(w: Walker, dt: number, activity: Activity, camera: THREE.Vector3, isl: IslandRuntime) {
    const r = w.rig.root;
    const face = Math.atan2(camera.x - isl.center.x - r.position.x, camera.z - isl.center.z - r.position.z);
    w.anim.activity = activity;
    w.anim.update(dt);
    r.rotation.y = lerpAngle(r.rotation.y, face, Math.min(1, dt * 4));
  }

  function followTrail(w: Walker, trail: Trail, dt: number, waving: boolean, env: PlayerEnv, isl: IslandRuntime) {
    const target = !env.inside ? 0 : env.station === null ? trail.hub : (trail.ends[env.station] ?? trail.hub);
    headTo(trail, target);
    const root = w.rig.root;
    while (queue.length) {
      const [x, z] = trail.pts[queue[0]!]!;
      toNext.set(x - root.position.x, 0, z - root.position.z);
      if (toNext.length() > REACHED) break;
      at = queue.shift()!;
    }
    if (!queue.length) {
      // Se queda mirándote y saluda de vez en cuando.
      idle(w, dt, waving ? 'wave' : 'idle', env.camera, isl);
      return;
    }
    const away = toNext.length();
    const speed = Math.min(HURRY, Math.max(WALK, remaining(trail, root.position) / 3.5));
    const stepLen = Math.min(away, dt * speed);
    root.position.addScaledVector(toNext, stepLen / away);
    strolled += stepLen;
    root.rotation.y = lerpAngle(root.rotation.y, Math.atan2(toNext.x, toNext.z), Math.min(1, dt * 8));
    w.anim.activity = 'walk';
    w.anim.update(dt, strolled * 6.2);
  }

  function update(dt: number, t: number, env: PlayerEnv) {
    const w = walker;
    if (!w) return;
    const place = places[env.focus] ?? home;
    if (place !== here || w.rig.root.parent !== place.isl.group) arrive(place, w);
    const waving = t % 10 > 7;
    if (place.trail) followTrail(w, place.trail, dt, waving, env, place.isl);
    else if (waving) idle(w, dt, 'wave', env.camera, place.isl);
    else walk(w, dt);

    const root = w.rig.root;
    marker.position.set(root.position.x, 0, root.position.z);
    cone.position.y = 2.85 + Math.sin(t * 3) * 0.12;
    cone.rotation.y = t * 1.5;
    const pulse = 1 + Math.sin(t * 2.4) * 0.08;
    ring.scale.set(pulse, pulse, 1);
  }

  setConfig(initial);
  return { setConfig, update };
}
