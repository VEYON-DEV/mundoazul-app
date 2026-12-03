import { type AvatarConfig, ISLANDS } from '@mundoazul/shared';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import * as THREE from 'three';
import { prefersReducedMotion } from '../../../lib/feedback';
import { createFpsMeter } from '../../../lib/perf';
import { SceneBackground } from '../../../ui/SceneBackground';
import { disposeObject } from '../../../world/blocks';
import { AvatarCanvas, StageLights, useAvatarRig } from '../../../world/avatar-stage';
import { HIP_Y } from '../../../world/person';
import { type Activity, CHAIR_GRIP, GAIT_STRIDE, isExerciseMove, PersonAnimator, PHONE_X, PHONE_Z, type PhoneStand, type Posture, postureOf, SEAT_FOOT_Z } from '../../../world/person-anim';
import { useFrame } from '../../../world/r3f';
import { attachExerciseProps } from './stage-props';
import { BACK_Z, buildChairScene, buildPathScene, PATH_PATTERN, POST_X } from './stage-scenery';

/*
 * Escenario 3D de los ejercicios: tu propio personaje hace cada movimiento
 * junto a una silla de bloques, o camina sin moverse de su sitio mientras el
 * camino pasa bajo sus pies. Mismas reglas que AvatarPreview: las personas
 * no proyectan sombra real, se libera la memoria al salir y el lienzo no
 * dibuja cuando la pantalla no se ve.
 *
 * A pantalla completa (sin `height`), los controles tapan arriba y abajo: la
 * cámara encuadra a tu personaje, de los pies a encima de la cabeza, justo en
 * la franja libre (`band`) y avisa en `anchor` dónde queda su cabeza en la
 * pantalla, para poner ahí el globo de lo que dice.
 */

export type StageScene = 'silla' | 'camino';

/** Lo que tapan los controles (y el globo), en px: el personaje se encuadra en el resto. */
export interface StageBand {
  top: number;
  bottom: number;
  /** A la derecha (la cámara del dúo). */
  right: number;
}

/** Punto de la pantalla, en px desde arriba a la izquierda del escenario. */
export interface StagePoint {
  x: number;
  y: number;
}

interface Props {
  config: AvatarConfig;
  /** Lo que hace el personaje: un ejercicio, una postura de descanso, 'walk', 'cheer'… */
  activity: Activity;
  scene: StageScene;
  /** Alto del recuadro. Sin alto, el escenario llena su contenedor (pantalla completa). */
  height?: number;
  band?: StageBand;
  /** Se actualiza con el punto justo encima de la cabeza (solo con `band`). */
  anchor?: SharedValue<StagePoint>;
  /** Ángulo de la cámara alrededor del personaje: 0 de frente, ~0.9 casi de costado. */
  view?: number;
  /** Cambia con cada ejercicio nuevo: las repeticiones vuelven a contarse desde cero. */
  exerciseKey?: string | number;
  /** Cada repetición completa (1, 2, 3…), justo cuando el personaje la termina. */
  onRep?: ((rep: number) => void) | undefined;
  /** Al enseñar a poner el celular ('placePhone'): dónde lo apoya. */
  stand?: PhoneStand;
  /** Descripción para el lector de pantalla. */
  label: string;
}

/** Color del Valle del Movimiento (su cielo de fondo). */
const VALLE = ISLANDS.find((i) => i.id === 'movimiento')!.color;

/** Ángulo vertical de la cámara en el recuadro. */
const FOV = 30;

/** Duración del velo que tapa el cambio de lugar (de la silla a su costado). */
const VEIL_MS = 220;

export function ExerciseStage({ config, activity, scene, height, band, anchor, view = 0.5, exerciseKey = 0, onRep, stand = 'silla', label }: Props) {
  const veil = useSharedValue(0);
  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }));
  const fade = useCallback(() => {
    veil.value = withSequence(withTiming(1, { duration: VEIL_MS }), withDelay(120, withTiming(0, { duration: 380 })));
  }, [veil]);
  // Para hacer ejercicio va con las manos libres (sin bastón, cartera ni libro).
  // Se arma de nuevo solo si el personaje cambia de verdad.
  const configKey = JSON.stringify({ ...config, hand: 'ninguno' });
  const rigConfig = useMemo(() => JSON.parse(configKey) as AvatarConfig, [configKey]);

  return (
    <View style={height === undefined ? styles.full : [styles.box, { height }]} accessible accessibilityRole="image" accessibilityLabel={label}>
      <SceneBackground tint={VALLE} hills={false} />
      <AvatarCanvas camera={{ fov: FOV, near: 0.1, far: 60, position: [1.6, 1.1, 3] }}>
        <StageScene
          config={rigConfig}
          activity={activity}
          scene={scene}
          view={view}
          exerciseKey={exerciseKey}
          onRep={onRep}
          stand={stand}
          onMove={fade}
          band={height === undefined ? band : undefined}
          anchor={anchor}
        />
      </AvatarCanvas>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.veil, veilStyle]} />
    </View>
  );
}

interface SceneProps {
  config: AvatarConfig;
  activity: Activity;
  scene: StageScene;
  view: number;
  exerciseKey: string | number;
  onRep: ((rep: number) => void) | undefined;
  stand: PhoneStand;
  /** El personaje cambia de lugar: se tapa un instante para que no se vea el salto. */
  onMove: () => void;
  band: StageBand | undefined;
  anchor: SharedValue<StagePoint> | undefined;
}

/** Velocidad de la caminata (unidades por segundo): unos 95 pasos por minuto, un paso moderado. */
const WALK_SPEED = 0.8;
/** La cámara mira un poco hacia abajo (alto sobre el punto que mira, por cada unidad de distancia). */
const LOOK_DOWN = 0.122;
/** Encima de la cabeza y de los brazos en alto, de pie, como mínimo (sin escalar). */
const ANCHOR_Y = 1.3;
/** Sobre lo más alto del pelo o del sombrero: ahí no llegan ni las manos al festejar (sin escalar). */
const CROWN_AIR = 0.07;
/** Sentado, lo más alto de tu personaje baja esto (medido con el personaje; sin escalar). */
const SEATED_DROP = 0.16;
/** Un poco de piso bajo los pies (sin escalar). */
const FLOOR_Y = -0.12;
/** Ancho que siempre se ve en la franja: tu personaje y la silla a su lado (sin escalar). */
const SPAN_W = 1.3;
/** Al poner el celular, también el lugar donde lo deja, unos pasos más allá. */
const PLACE_SPAN_W = 2.2;
/** Más abierto que esto, lo de los bordes se deforma. */
const MAX_FOV = 80;

function StageScene({ config, activity, scene, view, exerciseKey, onRep, stand, onMove, band, anchor }: SceneProps) {
  const st = useRef({ clock: 0, placed: false, camReady: false, moveAt: -1, key: exerciseKey, lastRep: 0, walked: 0, speed: 0, fov: FOV, offX: 0, offY: 0, reach: ANCHOR_Y, ax: -1, ay: -1 });
  const { holder, rig } = useAvatarRig(config, () => {
    st.current.placed = false;
  });
  const scale = rig.hipY / HIP_Y;
  const anim = useMemo(() => new PersonAnimator(rig, { activity: 'seatedRest', seed: 4 }), [rig]);
  // La pelota, las botellas, la toalla… de los ejercicios de las ruedas.
  const props = useMemo(() => attachExerciseProps(rig), [rig]);
  useEffect(() => () => props.dispose(), [props]);
  // Lo más alto de tu personaje de pie, recién armado: la cabeza, el pelo o el sombrero.
  const crown = useMemo(() => new THREE.Box3().setFromObject(rig.root).max.y / scale, [rig, scale]);
  const env = useMemo(() => (scene === 'silla' ? buildChairScene(scale) : buildPathScene()), [scene, scale]);
  const fps = useMemo(() => createFpsMeter('ejercicio'), []);
  // Lo último que llegó por props, para leerlo dentro del cuadro sin rearmar nada.
  const live = useRef({ activity, view, exerciseKey, onRep, stand, onMove, band, anchor });
  useEffect(() => {
    live.current = { activity, view, exerciseKey, onRep, stand, onMove, band, anchor };
  });
  const v = useMemo(
    () => ({
      place: new THREE.Vector3(),
      look: new THREE.Vector3(),
      cam: new THREE.Vector3(),
      camPos: new THREE.Vector3(),
      camLook: new THREE.Vector3(),
      head: new THREE.Vector3(),
    }),
    [],
  );

  useEffect(() => () => disposeObject(env.root), [env]);

  useFrame((state, dt) => {
    fps(dt);
    const s = st.current;
    const L = live.current;
    s.clock += dt;
    const reduce = prefersReducedMotion();
    // Con movimiento reducido, el mismo ejercicio pero más pausado.
    anim.tempo = reduce ? 0.8 : 1;
    const want = L.activity;

    // Dónde va: sentado en la silla, a su costado o de pie. Si cambia, se tapa el salto.
    placeFor(scene, postureOf(want), scale, v.place);
    if (!s.placed) {
      rig.root.position.copy(v.place);
      anim.activity = want;
      anim.snap();
      s.placed = true;
    } else if (s.moveAt < 0 && rig.root.position.distanceToSquared(v.place) > 1e-6) {
      s.moveAt = s.clock + VEIL_MS / 1000;
      L.onMove();
    }
    if (s.moveAt >= 0 && s.clock >= s.moveAt) {
      rig.root.position.copy(v.place);
      anim.activity = want;
      anim.snap();
      s.moveAt = -1;
    }

    // Ejercicio nuevo: se cuenta desde cero.
    if (L.exerciseKey !== s.key) {
      s.key = L.exerciseKey;
      anim.cycle = 0;
      s.lastRep = 0;
    }

    const stride = isExerciseMove(want) ? GAIT_STRIDE[want] : undefined;
    if (scene === 'camino' && stride !== undefined) {
      // Ejercicio caminando: el camino avanza justo lo de cada paso (los obstáculos llegan a los pies).
      if (anim.activity !== want) anim.cycle = Math.floor(anim.cycle);
      anim.activity = want;
      s.speed = 0;
      if (env.ground) env.ground.position.z = -((s.walked + anim.cycle * stride) % PATH_PATTERN);
    } else if (scene === 'camino') {
      // Arranca y frena poco a poco; el camino se mueve al ritmo exacto de los pasos.
      const target = want === 'walk' ? WALK_SPEED : 0;
      s.speed += (target - s.speed) * (1 - Math.exp(-dt * 2.5));
      s.walked += s.speed * dt;
      if (env.ground) env.ground.position.z = -(s.walked % PATH_PATTERN);
      const next = s.speed > 0.06 || want === 'walk' ? 'walk' : want;
      if (next !== anim.activity && isExerciseMove(next)) anim.cycle = Math.floor(anim.cycle);
      anim.activity = next;
    } else if (s.moveAt < 0 && anim.activity !== want) {
      // Al volver de un descanso, la repetición empieza de nuevo (no se cuenta dos veces).
      if (isExerciseMove(want)) anim.cycle = Math.floor(anim.cycle);
      anim.activity = want;
    }

    anim.lookAt(L.view * 0.55, -0.04);
    anim.stand = L.stand;
    anim.update(dt, (s.walked / scale) * 6.2);
    props.update(anim.activity, anim.cycle, L.stand);

    const rep = Math.floor(anim.cycle);
    if (isExerciseMove(anim.activity) && rep > s.lastRep) {
      s.lastRep = rep;
      L.onRep?.(rep);
    }

    // Cámara: rodea al personaje con suavidad hasta el ángulo de cada ejercicio.
    const camera = state.camera as THREE.PerspectiveCamera;
    const { width: W, height: H } = state.size;
    const k = reduce || !s.camReady ? 1 : 1 - Math.exp(-dt * 2.4);
    const dist = frame(scene, anim.activity, rig.root.position, scale, v.look);
    s.reach += (reachOf(anim.activity, crown) - s.reach) * k;
    if (L.band) {
      // La cámara se queda a la distancia de siempre (más lejos entraría en los árboles de
      // la isla) y abre el ángulo lo justo para que de los pies a lo más alto que llega en
      // esta postura llene la franja libre y entre la silla a lo ancho. La imagen se corre
      // para que el cuerpo quede en el centro de la franja y no detrás de los controles.
      const bandH = Math.max(H * 0.2, H - L.band.top - L.band.bottom);
      const bandW = Math.max(W * 0.4, W - L.band.right);
      const span = anim.activity === 'placePhone' ? PLACE_SPAN_W : SPAN_W;
      const seen = Math.max(((s.reach - FLOOR_Y) * scale * H) / bandH, (span * scale * H) / bandW);
      const fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(seen / (2 * dist))), FOV * 0.7, MAX_FOV);
      v.look.y = ((s.reach + FLOOR_Y) / 2) * scale;
      s.fov += (fov - s.fov) * k;
      s.offX += (L.band.right / 2 - s.offX) * k;
      s.offY += (H / 2 - (L.band.top + bandH / 2) - s.offY) * k;
      camera.fov = s.fov;
      camera.setViewOffset(W, H, s.offX, s.offY, W, H);
    }
    v.cam.set(v.look.x + Math.sin(L.view) * dist, v.look.y + dist * LOOK_DOWN, v.look.z + Math.cos(L.view) * dist);
    s.camReady = true;
    v.camPos.lerp(v.cam, k);
    v.camLook.lerp(v.look, k);
    camera.position.copy(v.camPos);
    camera.lookAt(v.camLook);

    // Dónde queda la cabeza en la pantalla: el globo de lo que dice va justo encima.
    if (L.anchor) {
      camera.updateMatrixWorld();
      v.head.set(rig.root.position.x, s.reach * scale, rig.root.position.z).project(camera);
      const ax = ((v.head.x + 1) / 2) * W;
      const ay = ((1 - v.head.y) / 2) * H;
      if (Math.abs(ax - s.ax) > 0.5 || Math.abs(ay - s.ay) > 0.5) {
        s.ax = ax;
        s.ay = ay;
        L.anchor.value = { x: ax, y: ay };
      }
    }
  });

  return (
    <>
      <StageLights />
      {scene === 'camino' ? <fog attach="fog" args={[0xe3f1ff, 4.5, 12]} /> : null}
      {/* dispose={null}: se liberan a mano (la sombra suave es compartida entre lienzos). */}
      <primitive object={env.root} dispose={null} />
      <primitive object={holder} dispose={null} />
    </>
  );
}

/* ---------- Dónde se pone el personaje y adónde mira la cámara ---------- */

/**
 * Hasta dónde llega tu personaje en lo que hace (sin escalar): de pie, encima de la
 * cabeza (o del sombrero) y de los brazos en alto; sentado, más abajo, salvo al
 * pararse de la silla. Ahí apunta el globo y hasta ahí encuadra la cámara.
 */
function reachOf(activity: Activity, crown: number): number {
  const standing = Math.max(crown + CROWN_AIR, ANCHOR_Y);
  // Al pararse de la silla (también para ir a poner el celular) llega a lo alto de pie.
  const rises = activity === 'sitToStand' || activity === 'sppbChairStand' || activity === 'placePhone';
  return postureOf(activity) === 'seated' && !rises ? standing - SEATED_DROP : standing;
}

function placeFor(scene: StageScene, posture: Posture, s: number, out: THREE.Vector3) {
  if (scene === 'camino' || posture === 'seated') return out.set(0, 0, 0);
  // De pie al costado de la silla, con la mano izquierda sobre la esquina del respaldo.
  if (posture === 'chair') return out.set((POST_X - CHAIR_GRIP.x) * s, 0, (BACK_Z - CHAIR_GRIP.z) * s);
  // De pie delante de la silla (donde termina al pararse).
  return out.set(0, 0, SEAT_FOOT_Z * s);
}

/**
 * Punto al que mira la cámara y a qué distancia, para que entre el cuerpo entero
 * (también al pararse o con los brazos arriba) y la silla; al poner el celular,
 * también el lugar donde lo deja.
 */
function frame(scene: StageScene, activity: Activity, at: THREE.Vector3, s: number, out: THREE.Vector3): number {
  const posture = postureOf(activity);
  if (activity === 'placePhone') {
    out.set(at.x + (PHONE_X / 2) * s, 0.45 * s, at.z + (PHONE_Z / 2) * s);
    return 4.4 * s;
  }
  if (scene === 'camino') {
    out.set(at.x, 0.74 * s, at.z);
    return 3.5 * s;
  }
  if (posture === 'seated') {
    out.set(at.x, 0.56 * s, at.z + 0.08 * s);
    return 3.45 * s;
  }
  if (posture === 'chair') {
    // Apoyado: el encuadre se corre hacia la silla para que se vean los dos.
    out.set(at.x - 0.24 * s, 0.6 * s, at.z + 0.14 * s);
    return 3.35 * s;
  }
  out.set(at.x, 0.74 * s, at.z);
  return 3.7 * s;
}

const styles = StyleSheet.create({
  box: { borderRadius: 28, overflow: 'hidden', backgroundColor: '#CFE8FB' },
  full: { ...StyleSheet.absoluteFill, backgroundColor: '#CFE8FB' },
  veil: { backgroundColor: '#E7F3FF' },
});
