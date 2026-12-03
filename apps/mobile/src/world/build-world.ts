import {
  type ActivityId,
  type AvatarConfig,
  type Island,
  type IslandId,
  type IslandState,
  ISLANDS,
  type ShopItemId,
  SPHERE_STATES,
  type SphereState,
} from '@mundoazul/shared';
import * as THREE from 'three';
import { BlockBatch, disposeOwned, seeded } from './blocks';
import { buildEnvironment } from './environment';
import { BUILDERS } from './islands';
import { type AnimEnv, AT_PORTAL, Kit, LIGHT_MATERIAL, PORTAL_AT, type ProgressView, type Pt, RIGHT, VIEW, walk, windTime } from './kit';
import { createPlayer, type PlayerPlace } from './player';
import { powerSphere } from './sphere';
import { type StationPads, stationPads } from './station-pads';
import { stationsOf } from './stations';
import { buildTrail } from './trail';
import { createWorldLights, paletteFor } from './world-light';
import { keyWorldShaders } from './world-shader-keys';

/*
 * El archipiélago de MundoAzul. Las islas van en fila a lo largo de RIGHT y la
 * cámara las mira desde el lado de VIEW (world-camera.ts). Cada isla la arma su builder (islands/*.ts)
 * con las piezas comunes del kit; aquí se juntan, se animan y se muestra el avance.
 */

export { PORTAL_AT, RIGHT, VIEW } from './kit';

export interface IslandRuntime {
  meta: Island;
  state: IslandState;
  center: THREE.Vector3;
  /** Distancia de la cámara a tu personaje en el carrusel. */
  dist: number;
  size: number;
  group: THREE.Group;
  portal: THREE.Group | null;
  /** Centro de interés (local, con altura): ahí mira la cámara dentro de la isla. */
  heart: THREE.Vector3;
  /** Distancia de cámara dentro de la isla. */
  insideDist: number;
  /** Donde te espera tu personaje en el carrusel (mundo): junto al portal o, en tu ciudad, en su paseo. */
  greet: THREE.Vector3;
  /** Una por actividad de la isla, en el orden del catálogo. */
  stations: StationRuntime[];
}

/** Lugar de una actividad, en coordenadas del mundo. */
export interface StationRuntime {
  activity: ActivityId;
  /** Donde flota su marca en la pantalla. */
  pin: THREE.Vector3;
  /** Lo que encuadra la cámara al elegirla: tu personaje y lo que representa la actividad. */
  focus: THREE.Vector3;
}

export interface WorldEnv {
  /** 0 = día, 1 = noche. */
  night: number;
  /** 0..1, luz cálida de la tarde. */
  dusk: number;
  /** Punto que mira la cámara: para mover la sombra y ocultar islas lejanas. */
  target: THREE.Vector3;
  /** Posición de la cámara (para el cielo, el mar y los reflejos). */
  camera: THREE.Vector3;
  /** Dentro de una isla: solo se dibuja y anima esa isla. */
  inside?: boolean;
  /** Isla que se está mirando: tu personaje te espera ahí. */
  focus?: number;
  /** Estación elegida dentro de esa isla: tu personaje camina hasta ella. */
  station?: number | null;
  /** Lo que ve la cámara: en el carrusel se dibujan justo las islas que entran en cuadro. */
  frustum?: THREE.Frustum;
}

/** Avance de la persona: estado de cada Esfera de Poder y lo que compró para su casa. */
export interface WorldProgress {
  spheres: Partial<Record<IslandId, SphereState>>;
  owned: readonly ShopItemId[];
}

export interface World {
  root: THREE.Group;
  islands: IslandRuntime[];
  /** Color de la niebla (el del horizonte según la hora). */
  fog: THREE.Color;
  /** Exposición sugerida para el render según la hora. */
  exposure: { value: number };
  setPlayer(cfg: AvatarConfig): void;
  /** Esferas, luces y flores de cada isla según su avance; lo comprado aparece en tu jardín. */
  setProgress(p: WorldProgress): void;
  update(dt: number, t: number, env: WorldEnv): void;
  /** Libera la memoria gráfica (llamar al rearmar el mundo). */
  dispose(): void;
}

/** Tu ciudad es la isla más grande; las temáticas, todas iguales. */
const sizeOf = (meta: Island) => (meta.home ? 38 : 30);
const GAP = 12;

interface Live extends PlayerPlace {
  kit: Kit;
  pads: StationPads | null;
  /** Todo lo que la isla puede mostrar, para saber si entra en cuadro. */
  bounds: THREE.Box3;
}

/** Donde se para tu personaje en cada estación (sin camino propio, al final de la ruta de entrada). */
const spotOf = (path: readonly Pt[], route: readonly Pt[]): Pt => path[path.length - 1] ?? route[route.length - 1]!;

/** Centro de un paseo (en tu ciudad, tu personaje va y viene por ahí). */
function midpoint(pts: readonly Pt[]): Pt {
  const n = Math.max(1, pts.length);
  return [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n];
}

/*
 * Matrices: three.js recalcula cada cuadro las de todo el árbol. Aquí las islas
 * no se mueven, así que se saltan las islas ocultas y la gente de las islas
 * que no se miran (su última pose ya quedó calculada).
 */
const baseUpdate = THREE.Object3D.prototype.updateMatrixWorld;
function skipHidden(this: THREE.Object3D, force?: boolean) {
  if (this.visible) baseUpdate.call(this, force);
}
function crowdUpdate(this: THREE.Object3D, force?: boolean) {
  if (force || this.userData.live) baseUpdate.call(this, force);
}

export function buildWorld(states: Partial<Record<IslandId, IslandState>>, avatar: AvatarConfig): World {
  keyWorldShaders();
  const root = new THREE.Group();
  // El mundo no se mueve: no hace falta que la escena obligue a recalcular todo.
  root.matrixAutoUpdate = false;
  root.updateMatrixWorld = function (this: THREE.Object3D) {
    baseUpdate.call(this, false);
  };
  const rand = seeded(7);
  const rnd = (a: number, b: number) => a + rand() * (b - a);

  /* Luces: sol cálido de costado con su sombra, cielo y relleno (world-light.ts) */
  const lights = createWorldLights(root);

  /* ---------- Las islas ---------- */
  let acc = 0;
  const lives: Live[] = ISLANDS.map((meta, i) => {
    const size = sizeOf(meta);
    if (i > 0) acc += (sizeOf(ISLANDS[i - 1]!) + size) / 2 + GAP;
    const group = new THREE.Group();
    const center = RIGHT.clone().multiplyScalar(acc);
    group.position.copy(center);
    group.matrixAutoUpdate = false;
    group.updateMatrix();
    group.updateMatrixWorld = skipHidden;
    root.add(group);
    const state = states[meta.id] ?? meta.initialState;
    const sleeping = state === 'dormida';
    const kit = new Kit(group, size, { seed: i * 17 + 5, color: meta.color, sleeping, ...(meta.home ? { home: true } : {}) });
    const layout = BUILDERS[meta.id](kit);
    const route: Pt[] = meta.home ? layout.route : [AT_PORTAL, [PORTAL_AT.x, PORTAL_AT.z + 1.2], ...layout.route];
    const specs = meta.home ? [] : stationsOf(meta.id, layout.heart);
    const spots = specs.map((st) => spotOf(st.path, route));
    const [gx, gz] = meta.home ? midpoint(route) : route[0]!;
    const isl: IslandRuntime = {
      meta,
      state,
      center,
      dist: meta.home ? 13 : 11.5,
      size,
      group,
      portal: meta.home ? null : kit.portal(meta.color, sleeping),
      heart: new THREE.Vector3(...layout.heart),
      insideDist: layout.insideDist,
      greet: new THREE.Vector3(gx, 0, gz).add(center),
      stations: specs.map((st, s) => ({
        activity: st.activity,
        pin: new THREE.Vector3(...st.at).add(center),
        focus: new THREE.Vector3((spots[s]![0] + st.at[0]) / 2, 1.2, (spots[s]![1] + st.at[2]) / 2).add(center),
      })),
    };
    if (layout.orb) powerSphere(kit, layout.orb, meta.color, sleeping);
    if (sleeping) {
      kit.cloudCover();
      kit.crowd.visible = false;
    }
    kit.finish();
    kit.crowd.updateMatrixWorld = crowdUpdate;
    for (const n of kit.npcs) n.root.updateMatrixWorld = skipHidden;
    const pads = spots.length ? stationPads(spots, meta.color) : null;
    if (pads) group.add(pads.group);
    // Con margen para lo que se mueve (vecinos, chorros, tu personaje).
    const bounds = new THREE.Box3().setFromObject(group).expandByScalar(2);
    if (meta.home) return { isl, kit, pads, bounds, loop: route };
    return { isl, kit, pads, bounds, trail: buildTrail(route, specs.map((st) => st.path)) };
  });
  const islands = lives.map((l) => l.isl);

  /* Nubes que pasan, altas y lejos detrás de las islas (la cámara está cerca y baja): esponjosas, con la base más gris */
  const clouds: { g: THREE.Object3D; v: number }[] = [];
  const span = acc + 120;
  for (let i = 0; i < 12; i++) {
    const cb = new BlockBatch({ jitter: 0.03, seed: i + 101 });
    const n = 4 + Math.floor(rand() * 4);
    const scale = rnd(1.0, 1.7);
    for (let j = 0; j < n; j++) {
      const w = rnd(1.8, 3.2) * scale;
      cb.box(w, rnd(1, 1.8) * scale, rnd(1.6, 2.8) * scale, '#FFFFFF', (j * 1.3 - n * 0.65) * scale, rnd(-0.2, 0.6) * scale, rnd(-0.7, 0.7) * scale);
    }
    cb.box(n * 1.3 * scale, 0.5 * scale, 2.2 * scale, '#E6EEF8', 0, -0.35 * scale, 0);
    const cloud = cb.build({ receiveShadow: false, castShadow: false });
    cloud.matrixAutoUpdate = true;
    const base = RIGHT.clone().multiplyScalar(rnd(-50, span - 50));
    const back = rnd(80, 160);
    cloud.position.set(base.x - VIEW.x * back, rnd(30, 46), base.z - VIEW.z * back);
    root.add(cloud);
    clouds.push({ g: cloud, v: rnd(0.2, 0.45) });
  }

  /* Cielo, mar, cordillera, pájaros, globo y mariposas */
  const environment = buildEnvironment(VIEW, RIGHT, span);
  environment.setIslands(islands.map((isl) => ({ center: isl.center, half: isl.size / 2 + 0.7 })));
  root.add(environment.group);

  /* ---------- Tu personaje ---------- */
  // Pasea frente a tu casa; en las islas te espera en el portal y camina hasta la estación elegida.
  const player = createPlayer(lives, avatar);

  /* ---------- Avance ---------- */
  const owned = new Set<ShopItemId>();
  function setProgress(p: WorldProgress) {
    owned.clear();
    for (const id of p.owned) owned.add(id);
    for (const L of lives) {
      const state = L.isl.state === 'dormida' ? 'dormida' : (p.spheres[L.isl.meta.id] ?? 'dormida');
      const view: ProgressView = { level: Math.max(0, SPHERE_STATES.indexOf(state)), owned };
      for (const hook of L.kit.hooks) hook(view);
    }
  }
  setProgress({ spheres: {}, owned: [] });

  /* ---------- Animación ---------- */
  const exposure = { value: 1 };
  const animEnv: AnimEnv = { night: 0, active: false, camLocal: new THREE.Vector3() };
  const ground = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  function update(dt: number, t: number, env: WorldEnv) {
    // Cielo, luces y faroles según la hora de Lima
    const pal = paletteFor(env.night, env.dusk);
    exposure.value = pal.exposure;
    environment.update(dt, t, { night: env.night, dusk: env.dusk, target: env.target, camera: env.camera }, pal);
    windTime.value = t;
    LIGHT_MATERIAL.emissiveIntensity = pal.lamps;

    // Dentro de una isla solo se dibuja esa; en el carrusel, las que entran en cuadro (o la
    // actual y sus vecinas, si no se sabe qué ve la cámara). Solo se anima la gente de la isla mirada.
    const near = env.target.dot(RIGHT);
    animEnv.night = env.night;
    for (const L of lives) {
      const d = Math.abs(L.isl.center.dot(RIGHT) - near);
      const visible = env.inside ? d < 24 : env.frustum ? env.frustum.intersectsBox(L.bounds) : d < 52;
      const active = visible && d < L.isl.size / 2 + 4;
      L.isl.group.visible = visible;
      L.kit.crowd.userData.live = active;
      if (!visible) continue;
      // En el carrusel la gente quieta se ve de lejos: una sola malla (muchas menos llamadas de dibujo).
      L.kit.setFar(!env.inside);
      animEnv.active = active;
      animEnv.camLocal.copy(env.camera).sub(L.isl.center);
      for (const a of L.kit.anims) a(dt, t, animEnv);
      if (!active || !L.kit.crowd.visible) continue;
      for (const w of L.kit.walkers) walk(w, dt);
      if (!L.kit.far) for (const n of L.kit.npcs) n.anim.update(dt);
    }
    // Las marcas de las estaciones solo se ven dentro de su isla.
    for (const [i, L] of lives.entries()) {
      if (!L.pads) continue;
      L.pads.group.visible = Boolean(env.inside) && i === env.focus;
      if (L.pads.group.visible) L.pads.update(t, env.station ?? null);
    }
    player.update(dt, t, { focus: env.focus ?? 0, inside: Boolean(env.inside), station: env.station ?? null, camera: env.camera });
    for (const c of clouds) c.g.position.addScaledVector(RIGHT, c.v * dt);

    // La sombra cubre la isla que miras (más nítida dentro de ella); el sol está donde lo pinta el cielo.
    const focus = lives[env.focus ?? 0] ?? lives[0]!;
    ground.set(env.target.x, 0, env.target.z);
    // En el carrusel casi todo lo que se ve está más allá de tu personaje: la sombra se corre hacia allá.
    if (!env.inside) ground.add(ahead.set(env.target.x - env.camera.x, 0, env.target.z - env.camera.z).setLength(6));
    lights.update(pal, ground, env.inside ? 17 : focus.isl.size * 0.72 + 2);
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    disposeOwned(root);
  }

  return { root, islands, fog: environment.fog, exposure, setPlayer: player.setConfig, setProgress, update, dispose };
}
