import { useIsFocused } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { PanResponder, Platform, StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { duskAmount, limaHour, nightAmount } from '../lib/lima-time';
import { createFpsMeter } from '../lib/perf';
import type { World } from './build-world';
import type { WorldController } from './controller';
import { Canvas, useFrame, useThree } from './r3f';
import { WorldGesture } from './world-gestures';
import { createWorldFog, prepareWorldScene, WORLD_CAMERA, worldStepper } from './world-render';

interface Props {
  world: World;
  controller: WorldController;
  onSwipe: (direction: 1 | -1) => void;
  /** Se llama con el primer cuadro dibujado. */
  onReady?: () => void;
  /** Cada cuadro, con la cámara ya ubicada: para poner en pantalla lo que sigue al 3D (marcas de estaciones). */
  onFrame?: (camera: THREE.Camera, size: { width: number; height: number }) => void;
}

/**
 * Lienzo 3D del mundo. Con un dedo, deslizar cambia de isla y, dentro de una
 * isla, arrastrar la hace girar; con dos dedos se acerca, aleja y gira
 * (world-gestures.ts).
 */
export function WorldCanvas({ world, controller, onSwipe, onReady, onFrame }: Props) {
  // Si la pestaña no se ve, el mundo no se dibuja (ahorra batería y evita trabas).
  const focused = useIsFocused();
  const responder = useMemo(() => {
    const gesture = new WorldGesture();
    const finish = (dx: number, dy: number, cancelled: boolean) => {
      const dir = gesture.end(dx, dy, cancelled);
      if (dir && controller.ui.mode === 'islas') onSwipe(dir);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 6 || g.numberActiveTouches > 1,
      // Mientras hay dos dedos, el gesto no se cede a otra vista.
      onPanResponderTerminationRequest: () => !gesture.multiTouch,
      onPanResponderGrant: (e) => {
        gesture.begin();
        gesture.touch(e.nativeEvent.touches);
      },
      // Cada dedo que se apoya o se levanta, aunque no se mueva (dos dedos que solo tocan no cambian de isla).
      onPanResponderStart: (e) => gesture.touch(e.nativeEvent.touches),
      onPanResponderEnd: (e) => gesture.touch(e.nativeEvent.touches),
      onPanResponderMove: (e, g) => gesture.move(e.nativeEvent.touches, g.dx, controller),
      onPanResponderRelease: (_e, g) => finish(g.dx, g.dy, false),
      onPanResponderTerminate: (_e, g) => finish(g.dx, g.dy, true),
    });
  }, [controller, onSwipe]);

  if (!focused) return null;
  return (
    <View style={StyleSheet.absoluteFill} {...responder.panHandlers}>
      <Canvas
        frameloop="always"
        shadows="percentage"
        camera={WORLD_CAMERA}
        gl={{ antialias: true }}
      >
        <Scene world={world} controller={controller} onReady={onReady} onFrame={onFrame} />
      </Canvas>
    </View>
  );
}

function Scene({ world, controller, onReady, onFrame }: Pick<Props, 'world' | 'controller' | 'onReady' | 'onFrame'>) {
  const { scene, size, gl, setDpr, viewport } = useThree();
  const fog = useMemo(() => createWorldFog(world), [world]);
  const step = useMemo(() => worldStepper(world, controller, fog), [world, controller, fog]);
  const perf = useRef({ frames: 0, time: 0, saving: false });
  const ready = useRef(false);
  const fps = useMemo(() => createFpsMeter('mundo'), []);

  // En web, pantallas 3x se dibujan a 2x (se ve igual y cuesta menos). En el celular
  // expo-gl fija el tamaño del lienzo y cambiar la densidad lo achicaría.
  useEffect(() => {
    if (Platform.OS === 'web' && viewport.dpr > 2) setDpr(2);
  }, [viewport.dpr, setDpr]);

  useLayoutEffect(() => {
    // Cada lienzo nuevo parte sin las sombras del anterior,
    // que eran de otro contexto: se crean de nuevo antes de su primer cuadro.
    world.root.traverse((o) => {
      const light = o as THREE.DirectionalLight;
      if (light.isDirectionalLight && light.shadow.map) {
        light.shadow.map.dispose();
        (light.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
      }
    });
  }, [gl, world]);

  useLayoutEffect(() => prepareWorldScene(scene, gl, fog), [scene, gl, fog]);

  useEffect(() => {
    controller.setAspect(size.width / Math.max(1, size.height));
  }, [controller, size.width, size.height]);

  useFrame((state, rawDt) => {
    fps(rawDt);
    const hour = limaHour();
    step(state.camera as THREE.PerspectiveCamera, gl, rawDt, { night: nightAmount(hour), dusk: duskAmount(hour) });
    onFrame?.(state.camera, state.size);
    if (!ready.current) {
      ready.current = true;
      onReady?.();
    }

    // Modo ahorro automático: si en 3 s no llega a 24 cuadros por segundo, apaga sombras y baja resolución.
    const p = perf.current;
    if (!p.saving) {
      p.frames += 1;
      p.time += rawDt;
      if (p.time >= 3) {
        if (p.frames / p.time < 24) {
          p.saving = true;
          gl.shadowMap.enabled = false;
          if (Platform.OS === 'web') setDpr(1);
        }
        p.frames = 0;
        p.time = 0;
      }
    }
  });

  // r3f no debe liberar el mundo al desmontar: comparte texturas y materiales con otros lienzos.
  // Lo libera world.dispose(), que respeta lo compartido.
  return <primitive object={world.root} dispose={null} />;
}
