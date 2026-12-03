import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { PreviewResources } from '../lib/previews/resources';
import { Canvas, useFrame, useThree } from './r3f.web';
import { buildEscena } from './escena-modelo';
import type { EscenaSurfaceProps } from './escena-viva-types';
import { STAGE_LIGHTS } from './stage-lighting';

export function EscenaSurface(props: EscenaSurfaceProps) {
  return (
    <Canvas
      style={{ position: 'absolute', inset: 0 }}
      dpr={[1, 1.5]}
      shadows="percentage"
      gl={{ alpha: true, antialias: false }}
      frameloop="always"
      onCreated={({ gl }) => {
        props.dispose.current = () => gl.forceContextLoss();
        props.onContextCreate();
      }}
    >
      <Shot {...props} />
    </Canvas>
  );
}

function Shot({ avatar, island, uso, onListo, dispose }: EscenaSurfaceProps) {
  const { size, gl } = useThree();
  const live = useRef<ReturnType<typeof buildEscena> | null>(null);
  const elapsed = useRef(0);
  const ready = useRef(false);
  const failed = useRef(false);
  useEffect(() => {
    const unavailable = () => { failed.current = true; onListo(false); };
    gl.domElement.addEventListener('webglcontextlost', unavailable);
    const resources = new PreviewResources();
    const shot = buildEscena(avatar, island, uso);
    live.current = shot;
    const restore = resources.isolate(shot.scene);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = STAGE_LIGHTS.exposure;
    gl.setClearColor(0x000000, 0);
    const closeCanvas = dispose.current;
    const close = () => {
      gl.domElement.removeEventListener('webglcontextlost', unavailable);
      live.current = null;
      restore();
      resources.dispose();
      shot.dispose();
      closeCanvas?.();
    };
    dispose.current = close;
  }, [avatar, island, uso, gl, dispose, onListo]);

  useEffect(() => {
    if (size.width > 0 && size.height > 0) live.current?.resize(size.width, size.height);
  }, [size.width, size.height]);

  useFrame((state, dt) => {
    const shot = live.current;
    if (!shot || failed.current) return;
    elapsed.current += dt;
    if (ready.current && elapsed.current < 1 / 30 - 0.0005) return;
    try {
      shot.step(Math.min(0.05, elapsed.current));
      elapsed.current = 0;
      state.gl.render(shot.scene, shot.camera);
      if (!ready.current) { ready.current = true; onListo(true); }
    } catch {
      failed.current = true;
      onListo(false);
    }
  }, 1);
  return null;
}
