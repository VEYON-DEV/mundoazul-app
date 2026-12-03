import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { previewCanvas } from '../src/lib/previews/expo-canvas';

// La causa de `[model-preview] context_unavailable` en Android: expo-gl 58 hace que su
// WebGL2RenderingContext herede de WebGLRenderingContext, y three rechaza esos contextos
// cuando se le pasan como `context`. El dibujante de miniaturas solo entrega un lienzo.
class FakeWebGL1 {}
class FakeExpoWebGL2 extends FakeWebGL1 {
  getContextAttributes() {
    return { alpha: true };
  }
}

describe('lienzo de miniaturas sobre expo-gl', () => {
  const g = globalThis as { WebGLRenderingContext?: unknown };
  const before = g.WebGLRenderingContext;
  afterEach(() => {
    g.WebGLRenderingContext = before;
  });

  it('pasar el contexto de Expo como `context` choca con la guarda de WebGL 1 de three', () => {
    g.WebGLRenderingContext = FakeWebGL1;
    const gl = new FakeExpoWebGL2();
    expect(() => new THREE.WebGLRenderer({ canvas: previewCanvas(gl, 8) as never, context: gl as never })).toThrow('WebGL 1 is not supported');
  });

  it('el lienzo entrega el mismo contexto a three por getContext, sin `context`', () => {
    g.WebGLRenderingContext = FakeWebGL1;
    const gl = new FakeExpoWebGL2();
    const canvas = previewCanvas(gl, 384);
    expect(canvas.getContext('webgl2')).toBe(gl);
    expect({ width: canvas.width, height: canvas.height }).toEqual({ width: 384, height: 384 });
    // Con solo el lienzo, three pasa la guarda y llega a pedir el contexto (aquí falla después por ser falso).
    let asked = false;
    const spy = { ...canvas, getContext: () => { asked = true; return gl; } };
    expect(() => new THREE.WebGLRenderer({ canvas: spy as never })).not.toThrow('WebGL 1 is not supported');
    expect(asked).toBe(true);
  });
});
