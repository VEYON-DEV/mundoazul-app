import { type AvatarConfig, type IslandId, ISLANDS } from '@mundoazul/shared';
import { useEffect, useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { useCurrentIsland } from '../lib/donde';
import { prefersReducedMotion } from '../lib/feedback';
import { SceneBackground } from '../ui/SceneBackground';
import { createFpsMeter } from '../lib/perf';
import { AvatarCanvas, StageLights, useAvatarRig } from './avatar-stage';
import { BlockBatch, blobShadow, disposeObject } from './blocks';
import { buildIslandScenery } from './island-backdrop';
import type { PersonRig } from './person';
import { type Activity, PersonAnimator } from './person-anim';
import { useFrame } from './r3f';
import type { StageFrame } from './stage-frame';

export type PreviewFocus = 'cara' | 'cuerpo';

/** Cuadro a cuadro, para que la interfaz ponga sus marcas sobre el personaje. */
export type AvatarProjector = (camera: THREE.Camera, size: { width: number; height: number }, rig: PersonRig) => void;

interface Props {
  config: AvatarConfig;
  /** Sin alto, ocupa todo el espacio que le dan. */
  height?: number;
  /** "cara" acerca la cámara al rostro; "cuerpo" muestra el personaje entero. */
  focus?: PreviewFocus;
  /** Sin caja ni cielo: para ponerlo sobre otro fondo. */
  bare?: boolean;
  /** Isla de fondo; por defecto, la isla donde está la persona en Mi Mundo. */
  island?: IslandId;
  /** Cambia `key` para que haga el gesto una vez (saludar, celebrar). */
  gesture?: { kind: Activity; key: number };
  /** Cada vez que sube, el personaje gira un cuarto de vuelta y se queda así (botón «Girar»). */
  turn?: number;
  /** Cada vez que sube, el personaje vuelve a mirar de frente y se queda así (botón «Frente»). */
  front?: number;
  /** Gira solo, despacio, mientras nadie lo mueve. */
  spin?: boolean;
  /** A pantalla completa, sin caja: la interfaz flota encima. */
  full?: boolean;
  /** Hueco que deja libre la interfaz: la cámara encuadra ahí al personaje entero o su cara. */
  frame?: StageFrame | undefined;
  /** Se llama en cada cuadro, ya con la cámara en su sitio. */
  onFrame?: AvatarProjector | undefined;
}

/**
 * Tu personaje parado en la isla donde estás (la misma del mundo, de fondo),
 * girando despacio. Se gira con el dedo o de a cuartos de vuelta; después de
 * moverlo se queda en ese ángulo (para revisar el cabello de lado o de atrás).
 */
export function AvatarPreview({ config, height, focus = 'cuerpo', bare = false, gesture, island, turn = 0, front = 0, spin = true, full = false, frame, onFrame }: Props) {
  const here = useCurrentIsland();
  const backdrop = bare ? null : (island ?? here);
  const tint = ISLANDS.find((i) => i.id === backdrop)?.color;
  const rot = useRef(0.35);
  /** Ángulo donde la persona lo dejó: mientras exista, no gira solo ni vuelve de frente. */
  const hold = useRef<number | null>(null);
  const dragging = useRef(false);
  const last = useRef(0);
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 4,
        onPanResponderGrant: () => {
          dragging.current = true;
          last.current = 0;
        },
        onPanResponderMove: (_e, g) => {
          rot.current += (g.dx - last.current) * 0.012;
          last.current = g.dx;
        },
        onPanResponderRelease: () => {
          dragging.current = false;
          hold.current = rot.current;
        },
        onPanResponderTerminate: () => {
          dragging.current = false;
          hold.current = rot.current;
        },
      }),
    [],
  );

  return (
    <View
      style={full ? styles.full : [bare ? null : styles.box, height === undefined ? styles.fill : { height }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Tu personaje de bloques. Desliza el dedo para girarlo."
      {...responder.panHandlers}
    >
      {bare ? null : <SceneBackground {...(tint ? { tint } : {})} hills={false} />}
      {/* A pantalla completa es el probador: el sol dibuja sombras reales y hay tarima. */}
      <AvatarCanvas shadows={full} camera={{ fov: 30, near: 0.1, far: 60, position: [0, 1.0, 3.6] }}>
        <PreviewScene config={config} pose={{ rot, hold, dragging }} focus={focus} gesture={gesture} island={backdrop} turn={turn} front={front} spin={spin} frame={frame} fitting={full} onFrame={onFrame} />
      </AvatarCanvas>
    </View>
  );
}

const FOCUS = {
  cuerpo: { pos: new THREE.Vector3(0, 1.0, 3.9), look: new THREE.Vector3(0, 0.7, 0) },
  cara: { pos: new THREE.Vector3(0, 1.12, 2.0), look: new THREE.Vector3(0, 1.04, 0) },
};

/** Lo que tiene que caber en el hueco libre (centro, alto y ancho en metros, con aire). */
const SUBJECT = {
  cuerpo: { center: new THREE.Vector3(0, 0.74, 0), h: 1.62, w: 0.95 },
  cara: { center: new THREE.Vector3(0, 1.05, 0), h: 0.64, w: 0.6 },
};

/** Hacia dónde mira la cámara en cada encuadre (del personaje hacia ella). */
const AXIS = {
  cuerpo: FOCUS.cuerpo.pos.clone().sub(FOCUS.cuerpo.look).normalize(),
  cara: FOCUS.cara.pos.clone().sub(FOCUS.cara.look).normalize(),
};

/**
 * Pone en `out` dónde va la cámara para que el personaje quepa en el hueco
 * libre: se aleja lo justo (por alto o por ancho). Devuelve cuánto hay que
 * correr la imagen (en fracciones de pantalla) para centrarlo en el hueco.
 */
function frameCamera(out: THREE.Vector3, focus: PreviewFocus, f: StageFrame, fov: number, aspect: number) {
  const s = SUBJECT[focus];
  const t = Math.tan((fov * Math.PI) / 360);
  const w = Math.max(0.2, f.right - f.left);
  const h = Math.max(0.2, f.bottom - f.top);
  const dist = Math.max(s.h / (2 * t * h), s.w / (2 * t * aspect * w));
  out.copy(s.center).addScaledVector(AXIS[focus], dist);
  return { x: 0.5 - (f.left + f.right) / 2, y: 0.5 - (f.top + f.bottom) / 2 };
}

/** Alto de la tarima del probador: tu personaje se para encima. */
const PLATFORM_TOP = 0.05;

/** Tarima redonda de mosaico, con borde de madera, bajo los pies (centrada en el origen). */
function buildPlatform(): THREE.Mesh {
  const b = new BlockBatch({ jitter: 0.03, seed: 11 });
  const r = 0.62;
  const px = 0.1;
  const tiles = ['#F3E3C3', '#E9D3AC', '#5B8DEF', '#F3E3C3'] as const;
  for (let x = -r; x <= r + 1e-6; x += px) {
    for (let z = -r; z <= r + 1e-6; z += px) {
      const d = Math.hypot(x, z);
      if (d > r) continue;
      const rim = d > r - 0.12;
      const color = rim ? (Math.round((x + z) / px) % 2 ? '#B9824F' : '#A8713F') : d > 0.34 && d < 0.44 ? '#3B6FD8' : tiles[Math.abs(Math.round(x / px) + Math.round(z / px)) % tiles.length]!;
      b.box(px, PLATFORM_TOP + (rim ? 0.015 : 0), px, color, x, 0, z);
    }
  }
  return b.build();
}

/** Giro del personaje, compartido entre el gesto del dedo y la escena. */
interface Pose {
  rot: React.RefObject<number>;
  hold: React.RefObject<number | null>;
  dragging: React.RefObject<boolean>;
}

function PreviewScene({
  config,
  pose,
  focus,
  gesture,
  island,
  turn,
  front,
  spin,
  frame,
  fitting,
  onFrame,
}: {
  config: AvatarConfig;
  pose: Pose;
  focus: PreviewFocus;
  gesture?: { kind: Activity; key: number } | undefined;
  island: IslandId | null;
  turn: number;
  front: number;
  spin: boolean;
  frame: StageFrame | undefined;
  fitting: boolean;
  onFrame: AvatarProjector | undefined;
}) {
  const { rot, hold, dragging } = pose;
  const { holder, rig } = useAvatarRig(config);
  // La isla donde estás, de fondo, con tu personaje en su sitio.
  const scenery = useMemo(() => (island ? buildIslandScenery(island) : null), [island]);
  useEffect(() => () => scenery?.dispose(), [scenery]);
  const stage = useMemo(() => {
    const b = new BlockBatch({ jitter: 0.05, seed: 3 });
    b.box(1.7, 0.16, 1.7, '#7CCB5B', 0, -0.16, 0);
    b.box(1.7, 0.3, 1.7, '#B98552', 0, -0.46, 0);
    for (const [x, z, c] of [[-0.6, 0.55, '#F28AB0'], [0.62, 0.5, '#FCD34D'], [-0.5, -0.6, '#FFFFFF'], [0.55, -0.55, '#C38BE8']] as const) {
      b.box(0.06, 0.06, 0.06, '#3E9B48', x, 0, z);
      b.box(0.08, 0.06, 0.08, c, x, 0.06, z);
    }
    return b.build();
  }, []);
  const blob = useMemo(() => blobShadow(0.9), []);
  useEffect(() => () => disposeObject(stage), [stage]);
  const platform = useMemo(() => (fitting ? buildPlatform() : null), [fitting]);
  useEffect(() => () => {
    if (platform) disposeObject(platform);
  }, [platform]);
  const lift = platform ? PLATFORM_TOP : 0;
  const anim = useMemo(() => new PersonAnimator(rig, { activity: 'idle', seed: 4 }), [rig]);
  const gestureUntil = useRef(0);
  const clock = useRef(0);
  const fps = useMemo(() => createFpsMeter('personaje'), []);
  const nextWave = useRef(3);
  const camPos = useRef(FOCUS.cuerpo.pos.clone());
  const camLook = useRef(FOCUS.cuerpo.look.clone());
  /** Hueco libre que la cámara va alcanzando, y el corrimiento de imagen ya aplicado. */
  const room = useRef<StageFrame | null>(null);
  const shift = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const framed = useRef(new THREE.Vector3());
  useEffect(() => {
    if (turn) hold.current = (hold.current ?? rot.current) + Math.PI / 2;
  }, [turn, rot, hold]);
  useEffect(() => {
    if (front) hold.current = Math.round(rot.current / (Math.PI * 2)) * Math.PI * 2;
  }, [front, rot, hold]);
  // Al pasar de la cara al cuerpo (o al revés) vuelve a su comportamiento normal.
  const shownFocus = useRef(focus);
  useEffect(() => {
    if (shownFocus.current === focus) return;
    shownFocus.current = focus;
    hold.current = null;
  }, [focus, hold]);

  useEffect(() => {
    if (!gesture) return;
    anim.activity = gesture.kind;
    gestureUntil.current = clock.current + 2.2;
  }, [anim, gesture]);

  useFrame((state, dt) => {
    fps(dt);
    clock.current += dt;
    const reduce = prefersReducedMotion();
    // Mientras el dedo lo gira, manda el dedo.
    if (!dragging.current) {
      if (hold.current !== null) {
        rot.current = reduce ? hold.current : rot.current + (hold.current - rot.current) * Math.min(1, dt * 6);
      } else if (focus === 'cara') {
        // De frente para ver bien la cara.
        const ahead = Math.round(rot.current / (Math.PI * 2)) * Math.PI * 2;
        rot.current += (ahead - rot.current) * Math.min(1, dt * 3);
      } else if (spin && !reduce) {
        rot.current += dt * 0.35;
      }
    }
    holder.rotation.y = rot.current;
    holder.position.y = lift;
    blob.position.y = lift + 0.012;

    // Saluda de vez en cuando; después vuelve a quedarse tranquilo.
    if (clock.current > gestureUntil.current) {
      if (clock.current > nextWave.current && focus === 'cuerpo') {
        anim.activity = 'wave';
        gestureUntil.current = clock.current + 1.6;
        nextWave.current = clock.current + 7 + Math.random() * 4;
      } else {
        anim.activity = 'idle';
      }
    }
    if (focus === 'cara') anim.lookAt(0, 0);
    anim.update(dt);

    const k = reduce ? 1 : Math.min(1, dt * 4);
    let target = FOCUS[focus];
    const cam = state.camera as THREE.PerspectiveCamera;
    if (frame) {
      // El hueco cambia al abrir o cerrar paneles: la cámara lo sigue suave.
      const r = (room.current ??= { ...frame });
      for (const side of ['left', 'top', 'right', 'bottom'] as const) r[side] += (frame[side] - r[side]) * k;
      const { width, height } = state.size;
      const off = frameCamera(framed.current, focus, r, cam.fov, width / Math.max(1, height));
      target = { pos: framed.current, look: SUBJECT[focus].center };
      const x = off.x * width;
      const y = off.y * height;
      const s = shift.current;
      if (Math.abs(s.x - x) > 0.5 || Math.abs(s.y - y) > 0.5 || s.w !== width || s.h !== height) {
        cam.setViewOffset(width, height, x, y, width, height);
        shift.current = { x, y, w: width, h: height };
      }
    }
    camPos.current.lerp(target.pos, k);
    camLook.current.lerp(target.look, k);
    cam.position.copy(camPos.current);
    cam.lookAt(camLook.current);
    onFrame?.(cam, state.size, rig);
  });

  return (
    <>
      <StageLights {...(fitting ? { shadow: 1.6 } : {})} />
      {/* dispose={null}: se liberan a mano (la sombra suave es compartida entre lienzos). */}
      {scenery ? <primitive object={scenery.root} dispose={null} /> : <primitive object={stage} dispose={null} />}
      {platform ? <primitive object={platform} dispose={null} /> : null}
      <primitive object={blob} dispose={null} />
      <primitive object={holder} dispose={null} />
    </>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 28, overflow: 'hidden', backgroundColor: '#CFE8FB' },
  fill: { flex: 1 },
  full: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#CFE8FB' },
});
