/* Tipos de timeline.js (copia aprobada; ver provenance.json). Solo lo que usa la app. */

export declare const WIDTH: 1280;
export declare const HEIGHT: 720;
export declare const FPS: 24;
export declare const FRAMES: 192;
export declare const LAST: 191;

export declare const COLORS: {
  readonly fondo: string;
  readonly nucleo: string;
  readonly planeta: string;
  readonly sombra: string;
  readonly anillo: string;
  readonly cohete: string;
  readonly ventana: string;
  readonly marco: string;
  readonly llama: string;
  readonly estrella: string;
  readonly mundo: string;
  readonly azul: string;
};

export declare const BEATS: { readonly corePop: number; readonly touchdown: number; readonly mundo: number };
export declare const CAMERA: { readonly hero: { x: number; y: number }; readonly final: { x: number; y: number } };
export declare const PLANET: { readonly radius: number; readonly coreRadius: number; readonly shade: number };
export declare const ROCKET: { readonly scale: number; readonly height: number; readonly pivot: number };
export declare const RING: { readonly rx: number; readonly ry: number; readonly tilt: number; readonly width: number };
