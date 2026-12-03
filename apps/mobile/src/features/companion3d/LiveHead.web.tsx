import type { AvatarConfig } from '@mundoazul/shared';
import { type ComponentRef, memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { BLOCK_MATERIAL } from '../../world/blocks';
import { STAGE_LIGHTS, stageLights } from '../../world/stage-lighting';
import { animating, type Facing, HEAD_MOTION, type HeadPhase, type HeadPose, poseAt, REST_POSE } from './head-motion';
import { headMesh } from './head-packet';
import { headCamera, modelMatrix } from './head-scene';
import type { LiveHeadProps } from './LiveHead';

/*
 * La misma cabeza en Expo web (la vista rápida en el navegador): los triángulos
 * de headMesh (los que empaqueta buildHeadPacket), con el material de bloques,
 * las luces del retrato, su cámara y la tabla de movimiento, dibujados por three
 * como el mundo. Solo dibuja mientras se mueve; quieta no pide más cuadros. El
 * contexto WebGL existe solo con `active`: al ocultarse se suelta entero y al
 * volver se arma otro con la misma cabeza y momento. Si el navegador no da WebGL
 * o lo pierde, avisa una vez y quien la usa queda sin cara. No es la evidencia
 * del teléfono: allí dibuja el nativo.
 */

export const liveHeadSupported = typeof document !== 'undefined';

const PIVOT: [number, number, number] = [0, 0, 0];

export const LiveHead = memo(function LiveHead({ avatar, phase, phrase, facing, active, size, still = false, onUnavailable }: LiveHeadProps) {
  const host = useRef<ComponentRef<typeof View>>(null);
  const head = useRef<WebHead | null>(null);
  const report = useRef(onUnavailable);
  report.current = onUnavailable;
  const latest = useRef({ avatar, phase, facing, still, size });
  latest.current = { avatar, phase, facing, still, size };
  const said = useRef({ phase, phrase });
  // Una falla se avisa una sola vez; quitar o esconder la cabeza no es una falla.
  const [fail] = useState(() => {
    let failed = false;
    return (reason: string) => {
      if (failed) return;
      failed = true;
      head.current?.dispose();
      head.current = null;
      report.current(reason);
    };
  });

  // El contexto WebGL existe solo mientras se ve: oculta (o desmontada) suelta GPU y contexto.
  useEffect(() => {
    const element = host.current as unknown as HTMLElement | null;
    if (!active || !element) return;
    let made: WebHead | null = null;
    try {
      made = new WebHead(element, fail);
      head.current = made;
      const s = latest.current;
      made.resize(s.size);
      made.setState(s.phase, s.facing, s.still, false);
      made.setAvatar(s.avatar);
    } catch (error) {
      made?.dispose();
      fail(error instanceof Error && made ? error.message : 'webgl');
    }
    return () => {
      if (head.current === made) head.current = null;
      made?.dispose();
    };
  }, [active, fail]);

  useEffect(() => head.current?.resize(size), [size]);

  useEffect(() => {
    try {
      head.current?.setAvatar(avatar);
    } catch (error) {
      fail(error instanceof Error ? error.message : 'head_packet');
    }
  }, [avatar, fail]);

  useEffect(() => {
    // Una frase nueva mientras habla renueva su vaivén, como en el nativo.
    const restart = phase === 'talking' && said.current.phase === 'talking' && phrase !== said.current.phrase;
    said.current = { phase, phrase };
    head.current?.setState(phase, facing, still, restart);
  }, [phase, phrase, facing, still]);

  return <View ref={host} pointerEvents="none" style={[styles.host, { width: size, height: size }]} />;
});

class WebHead {
  private readonly canvas = document.createElement('canvas');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), BLOCK_MATERIAL);
  private readonly lost = (e: Event) => {
    e.preventDefault();
    this.fail('context_lost');
  };
  private avatar: AvatarConfig | null = null;
  private phase: HeadPhase = 'idle';
  private facing: Facing = 1;
  private still = false;
  private disposed = false;
  private from: HeadPose = REST_POSE;
  private pose: HeadPose = REST_POSE;
  private startedAt = performance.now();
  private drawnAt = 0;
  private frame = 0;

  constructor(
    host: HTMLElement,
    private readonly fail: (reason: string) => void,
  ) {
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = STAGE_LIGHTS.exposure;
    this.mesh.matrixAutoUpdate = false;
    this.scene.add(...stageLights(), this.mesh);
    this.canvas.addEventListener('webglcontextlost', this.lost);
    host.appendChild(this.canvas);
  }

  resize(size: number) {
    this.renderer.setSize(size, size, false);
    this.draw();
  }

  /** Arma la cabeza de este personaje; con el mismo objeto no hace nada. */
  setAvatar(next: AvatarConfig) {
    if (next === this.avatar) return;
    const mesh = headMesh(next);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(mesh.position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(mesh.color, 3));
    geometry.setIndex(new THREE.BufferAttribute(mesh.index, 1));
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    const view = headCamera(mesh.position, PIVOT);
    this.camera.fov = view.fov;
    this.camera.near = view.near;
    this.camera.far = view.far;
    this.camera.aspect = 1;
    this.camera.position.set(...view.eye);
    this.camera.lookAt(...view.target);
    this.camera.updateProjectionMatrix();
    this.avatar = next;
    this.draw();
  }

  setState(phase: HeadPhase, facing: Facing, still: boolean, restart: boolean) {
    if (phase === this.phase && facing === this.facing && still === this.still && !restart) return;
    this.phase = phase;
    this.facing = facing;
    this.still = still;
    this.from = this.pose;
    this.startedAt = performance.now();
    this.draw();
  }

  /** Suelta geometría, programa y contexto ya (sin esperar al recolector); no avisa como falla. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.mesh.geometry.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  /** Un cuadro ya y, si el momento se mueve, los siguientes a su tope de cuadros por segundo. */
  private draw = () => {
    cancelAnimationFrame(this.frame);
    if (this.disposed || !this.avatar) return;
    const motion = HEAD_MOTION[this.phase];
    const now = performance.now();
    const t = now - this.startedAt;
    const moving = animating(motion, t, this.still);
    if (!moving || now - this.drawnAt >= 1000 / Math.max(1, motion.fps) - 2) {
      this.pose = poseAt(motion, this.from, t, this.facing, this.still);
      this.mesh.matrix.fromArray(modelMatrix(this.pose, PIVOT));
      this.mesh.matrixWorldNeedsUpdate = true;
      this.renderer.render(this.scene, this.camera);
      this.drawnAt = now;
    }
    if (moving) this.frame = requestAnimationFrame(this.draw);
  };
}

const styles = StyleSheet.create({
  host: { position: 'relative', overflow: 'hidden' },
});
