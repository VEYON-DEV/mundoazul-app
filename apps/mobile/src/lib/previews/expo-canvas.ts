/*
 * El lienzo que three.js necesita alrededor de un contexto propio de expo-gl.
 *
 * three r163+ rechaza con «WebGL 1 is not supported since r163» todo `context`
 * que sea `instanceof WebGLRenderingContext`, y expo-gl 58 hace que su
 * WebGL2RenderingContext herede de WebGLRenderingContext: pasarle el contexto
 * como `context` fallaba siempre en el celular (`[model-preview]
 * context_unavailable`) y los retratos 3D caían al dibujo vectorial. Como hace
 * @react-three/fiber con el lienzo del mundo, three recibe solo un lienzo cuyo
 * getContext devuelve el contexto de Expo.
 */

/** Lo mínimo de un contexto que three lee antes de dibujar. */
interface ContextLike {
  getContextAttributes(): unknown;
}

export interface PreviewCanvas<GL> {
  width: number;
  height: number;
  style: Record<string, never>;
  addEventListener(): void;
  removeEventListener(): void;
  setAttribute(): void;
  getContext(kind?: string): GL;
}

export function previewCanvas<GL extends ContextLike>(gl: GL, size: number): PreviewCanvas<GL> {
  return {
    width: size,
    height: size,
    style: {},
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    getContext: () => gl,
  };
}
