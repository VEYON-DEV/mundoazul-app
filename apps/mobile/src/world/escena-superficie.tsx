import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useRef } from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { previewCanvas } from '../lib/previews/expo-canvas';
import { PreviewResources } from '../lib/previews/resources';
import { buildEscena } from './escena-modelo';
import type { EscenaSurfaceProps } from './escena-viva-types';
import { STAGE_LIGHTS } from './stage-lighting';

export function EscenaSurface(props: EscenaSurfaceProps) {
  const latest = useRef(props);
  latest.current = props;
  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    const { avatar, island, uso, dispose, onListo, onContextCreate } = latest.current;
    onContextCreate();
    dispose.current = startNative(gl, avatar, island, uso, onListo);
  }, []);
  return <GLView style={StyleSheet.absoluteFill} msaaSamples={0} onContextCreate={onContextCreate} />;
}

function startNative(
  gl: ExpoWebGLRenderingContext,
  avatar: EscenaSurfaceProps['avatar'],
  island: EscenaSurfaceProps['island'],
  uso: EscenaSurfaceProps['uso'],
  onReady: EscenaSurfaceProps['onListo'],
) {
  let animation = 0;
  let renderer: THREE.WebGLRenderer | undefined;
  let target: THREE.WebGLRenderTarget | undefined;
  let output: OutputPass | undefined;
  let frame: ReturnType<typeof buildEscena> | undefined;
  let releaseResources: (() => void) | undefined;
  const resources = new PreviewResources();
  const release = async () => {
    cancelAnimationFrame(animation);
    try {
      releaseResources?.();
      resources.dispose();
      frame?.dispose();
      target?.dispose();
      output?.dispose();
      renderer?.dispose();
    } finally {
      await GLView.destroyContextAsync(gl);
    }
  };
  try {
    const engine = renderer = new THREE.WebGLRenderer({
      canvas: previewCanvas(gl, gl.drawingBufferWidth) as unknown as HTMLCanvasElement,
      alpha: true, antialias: false,
    });
    engine.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false);
    engine.setClearColor(0x000000, 0);
    engine.toneMapping = THREE.ACESFilmicToneMapping;
    engine.toneMappingExposure = STAGE_LIGHTS.exposure;
    engine.shadowMap.enabled = true;
    engine.shadowMap.type = THREE.PCFShadowMap;
    const scale = Math.min(1, 1.5 / PixelRatio.get());
    const width = Math.max(1, Math.round(gl.drawingBufferWidth * scale));
    const height = Math.max(1, Math.round(gl.drawingBufferHeight * scale));
    const backBuffer = target = new THREE.WebGLRenderTarget(width, height, {
      type: engine.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    });
    const present = output = new OutputPass();
    present.renderToScreen = true;
    const shot = frame = buildEscena(avatar, island, uso);
    releaseResources = resources.isolate(shot.scene);
    shot.resize(width, height);
    let last = 0;
    let ready = false;
    const draw = (time: number) => {
      try {
        if (!ready || time - last >= 1000 / 30 - 0.5) {
          shot.step(ready ? Math.min(0.05, (time - last) / 1000) : 0);
          engine.setRenderTarget(backBuffer);
          engine.render(shot.scene, shot.camera);
          present.render(engine, backBuffer, backBuffer, 0, false);
          gl.endFrameEXP();
          last = time;
          if (!ready) { ready = true; onReady(true); }
        }
        animation = requestAnimationFrame(draw);
      } catch {
        onReady(false);
      }
    };
    animation = requestAnimationFrame(draw);
  } catch {
    onReady(false);
  }
  return release;
}
