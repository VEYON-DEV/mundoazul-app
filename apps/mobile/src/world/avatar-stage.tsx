import type { AvatarConfig } from '@mundoazul/shared';
import { useIsFocused } from 'expo-router';
import { type ComponentProps, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { disposeObject } from './blocks';
import { buildPerson, type PersonRig } from './person';
import { Canvas, useThree } from './r3f';
import { STAGE_LIGHTS, STAGE_SHADOW } from './stage-lighting';

/*
 * Piezas comunes de los escenarios donde aparece tu personaje (estudio, casa,
 * ejercicios): el lienzo que se pausa fuera de pantalla, las luces y el armado
 * y la liberación del personaje.
 */

type Camera = ComponentProps<typeof Canvas>['camera'];

/**
 * Lienzo 3D que deja de dibujar cuando la pantalla no está a la vista (las
 * pestañas no se desmontan). Con `shadows` el sol proyecta sombras reales; en
 * Android ese lienzo se estrena en cada vuelta, como el del mundo: el contexto
 * GL de la visita anterior muere y su mapa de sombras ya no sirve.
 */
export function AvatarCanvas({ camera, shadows = false, children }: { camera: Camera; shadows?: boolean; children: ReactNode }) {
  const focused = useIsFocused();
  const visit = useVisit(focused);
  return (
    <Canvas key={shadows && Platform.OS === 'android' ? visit : 0} frameloop={focused ? 'always' : 'never'} shadows={shadows ? 'percentage' : false} camera={camera}>
      {children}
    </Canvas>
  );
}

/** Cuántas veces volvió la pantalla a la vista; cambia en el mismo render en que vuelve. */
function useVisit(focused: boolean): number {
  const [visit, setVisit] = useState({ n: 0, focused });
  if (visit.focused !== focused) setVisit({ n: focused ? visit.n + 1 : visit.n, focused });
  return visit.n;
}

/**
 * Tono de color y luces del personaje: sol tibio, relleno frío y contraluz.
 * `shadow` es el radio (m) alrededor del centro donde el sol dibuja sombras
 * reales; sin él, solo la sombra suave bajo los pies.
 */
export function StageLights({ shadow }: { shadow?: number } = {}) {
  const { gl } = useThree();
  const { exposure, sky, key, fill, rim } = STAGE_LIGHTS;
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = exposure;
  }, [gl, exposure]);
  const sun = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const light = sun.current;
    if (!light || !shadow) return;
    const cam = light.shadow.camera;
    cam.left = cam.bottom = -shadow;
    cam.right = cam.top = shadow;
    cam.near = 0.5;
    cam.far = 12 + shadow * 2;
    cam.updateProjectionMatrix();
    light.shadow.mapSize.set(STAGE_SHADOW.mapSize, STAGE_SHADOW.mapSize);
    light.shadow.radius = STAGE_SHADOW.radius;
    light.shadow.bias = STAGE_SHADOW.bias;
    light.shadow.normalBias = STAGE_SHADOW.normalBias;
  }, [shadow]);
  return (
    <>
      <hemisphereLight args={[sky.color, sky.ground, sky.intensity]} />
      <directionalLight ref={sun} position={[...key.position]} intensity={key.intensity} color={key.color} castShadow={Boolean(shadow)} />
      <directionalLight position={[...fill.position]} intensity={fill.intensity} color={fill.color} />
      <directionalLight position={[...rim.position]} intensity={rim.intensity} color={rim.color} />
    </>
  );
}

/** Arma el personaje dentro de un grupo y lo libera al cambiarlo o al salir. */
export function useAvatarRig(config: AvatarConfig, onAttach?: (rig: PersonRig) => void): { holder: THREE.Group; rig: PersonRig } {
  const holder = useMemo(() => new THREE.Group(), []);
  const rig = useMemo(() => buildPerson(config), [config]);
  const attach = useRef(onAttach);
  attach.current = onAttach;
  useEffect(() => {
    holder.add(rig.root);
    attach.current?.(rig);
    return () => {
      holder.remove(rig.root);
      disposeObject(rig.root);
    };
  }, [holder, rig]);
  return { holder, rig };
}
