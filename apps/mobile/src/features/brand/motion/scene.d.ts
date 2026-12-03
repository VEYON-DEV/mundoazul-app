/* Tipos de scene.js (copia aprobada; ver provenance.json). Solo lo que usa la app. */

export interface PlanetState {
  visible: boolean;
  radius: number;
  sx: number;
  sy: number;
  color: string;
  shade: number;
  splash: { radius: number; width: number } | null;
}

export interface StarState {
  x: number;
  y: number;
  r: number;
  color: string;
  scale: number;
}

export type RocketState =
  | { visible: false }
  | {
      visible: true;
      pos: { x: number; y: number; z: number };
      heading: number;
      foreshorten: number;
      depthScale: number;
      squash: { sx: number; sy: number };
      throttle: number;
      landed: boolean;
    };

export interface SceneState {
  t: number;
  phase: string;
  camera: { x: number; y: number };
  planet: PlanetState;
  stars: StarState[];
  rocket: RocketState;
  flame: number;
  ring: { from: number; to: number } | null;
}

/** Estado de toda la escena en el fotograma t (admite fracciones). */
export declare function sceneAt(t: number): SceneState;

/** SVG de 1280 × 720 del fotograma; `width` y `height` solo cambian esos atributos. */
export declare function renderFrame(frame: number, size?: { width?: number; height?: number }): string;
