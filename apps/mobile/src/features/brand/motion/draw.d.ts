/* Tipos de draw.js (copia aprobada; ver provenance.json). Cada función devuelve un fragmento SVG. */
import type { PlanetState, RocketState, SceneState, StarState } from './scene.js';

export declare function planetDefs(radius: number): string;
export declare function squashed(p: PlanetState, body: string): string;
export declare function drawPlanet(p: PlanetState): string;
export declare function ringPaths(sweep: SceneState['ring']): { back: string; front: string; shadow: string };
export declare function drawRocket(rocket: RocketState, flameLength: number): string;
export declare function drawStars(stars: StarState[]): string;
