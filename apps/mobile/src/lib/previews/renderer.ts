import { Directory, File, Paths } from 'expo-file-system';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { previewCanvas } from './expo-canvas';
import { PreviewResources } from './resources';
import { scheduleSceneCleanup } from './scene-files';
import { PREVIEW_SIZE, type PreviewSource } from './types';

export { acquireSceneFile } from './scene-files';

interface Surface {
  gl: ExpoWebGLRenderingContext;
  renderer: THREE.WebGLRenderer;
  target: THREE.WebGLRenderTarget;
  output: THREE.WebGLRenderTarget;
  pass: OutputPass;
  resources: PreviewResources;
}

let surface: Promise<Surface> | null = null;
let directory: Directory | null = null;
let sequence = 0;

function previewDirectory(): Directory {
  if (directory?.exists) return directory;
  const own = new Directory(Paths.cache, 'model-previews-v1');
  own.create({ idempotent: true, intermediates: true });
  // Only ephemeral editor/portrait renders live in this directory.
  for (const entry of own.list()) {
    if (entry instanceof File && /^preview-\d+\.png$/.test(entry.name)) removePreview(entry.uri);
  }
  directory = own;
  return own;
}

async function createSurface(): Promise<Surface> {
  const gl = await GLView.createContextAsync();
  let renderer: THREE.WebGLRenderer | undefined;
  try {
    // Only a canvas whose getContext returns Expo's context: three's WebGL1 guard
    // rejects expo-gl 58 contexts passed as `context` (see expo-canvas.ts).
    renderer = new THREE.WebGLRenderer({
      canvas: previewCanvas(gl, PREVIEW_SIZE) as unknown as HTMLCanvasElement,
      alpha: true, antialias: false,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(PREVIEW_SIZE, PREVIEW_SIZE, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const target = new THREE.WebGLRenderTarget(PREVIEW_SIZE, PREVIEW_SIZE, {
      depthBuffer: true, stencilBuffer: false, generateMipmaps: false,
      type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    });
    const output = new THREE.WebGLRenderTarget(PREVIEW_SIZE, PREVIEW_SIZE, {
      depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
    });
    return { gl, renderer, target, output, pass: new OutputPass(), resources: new PreviewResources() };
  } catch (error) {
    renderer?.dispose();
    await GLView.destroyContextAsync(gl);
    throw error;
  }
}

export async function renderPreview(source: PreviewSource, persistentUri?: string): Promise<string> {
  // PreviewCache serializes every call, including pending context destruction.
  let current: Surface | undefined;
  let phase: 'context' | 'model' | 'render' | 'snapshot' | 'cache' = 'context';
  let frame: ReturnType<PreviewSource['create']> | undefined;
  let releaseResources: (() => void) | undefined;
  let snapshot: File | undefined;
  try {
    current = await (surface ??= createSurface());
    const { width, height } = source.size ?? { width: PREVIEW_SIZE, height: PREVIEW_SIZE };
    current.target.setSize(width, height);
    current.output.setSize(width, height);
    current.renderer.shadowMap.enabled = Boolean(source.shadows);
    current.renderer.shadowMap.type = THREE.PCFShadowMap;
    phase = 'model';
    frame = source.create();
    releaseResources = current.resources.isolate(frame.scene);
    phase = 'render';
    current.renderer.toneMappingExposure = source.exposure ?? 1.05;
    current.renderer.setRenderTarget(current.target);
    current.renderer.setClearColor(0x000000, 0);
    current.renderer.clear();
    current.renderer.render(frame.scene, frame.camera);
    // Offscreen targets skip screen tone mapping; use Three's official output pass.
    current.pass.render(current.renderer, current.output, current.target, 0, false);
    // Expo snapshots flush ended batches only. Submit this frame explicitly so
    // a warm shader cannot leave the image empty or one request behind.
    current.gl.endFrameEXP();
    // Expo headless snapshots read the currently bound target by default. Its
    // FRAMEBUFFER_BINDING query is unimplemented, so never query Three internals.
    phase = 'snapshot';
    const result = await GLView.takeSnapshotAsync(current.gl, {
      format: 'png', flip: Platform.OS !== 'android',
      rect: { x: 0, y: 0, width, height },
    });
    phase = 'cache';
    snapshot = new File(result.localUri);
    const destination = persistentUri
      ? new File(persistentUri)
      : new File(previewDirectory(), `preview-${++sequence}.png`);
    await snapshot.move(destination, { overwrite: Boolean(persistentUri) });
    snapshot = undefined;
    if (persistentUri) scheduleSceneCleanup();
    return destination.uri;
  } catch {
    // Fixed phase codes aid native verification without recording configs or exceptions.
    console.warn(`[model-preview] ${phase}_unavailable`);
    throw new Error('preview_unavailable');
  } finally {
    // The target is offscreen; no live world renderer or GLView is touched.
    current?.renderer.setRenderTarget(null);
    try { releaseResources?.(); } finally {
      try { frame?.dispose(); } finally { if (snapshot) removePreview(snapshot.uri); }
    }
  }
}

export async function closePreviewRenderer(): Promise<void> {
  const pending = surface;
  surface = null;
  if (!pending) return;
  let current: Surface;
  try { current = await pending; } catch { return; }
  try {
    current.resources.dispose();
    current.target.dispose();
    current.output.dispose();
    current.pass.dispose();
    current.renderer.dispose();
  } finally {
    await GLView.destroyContextAsync(current.gl);
  }
}

export function removePreview(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Cache files can already have been reclaimed by Android; deletion is best effort.
    return;
  }
}
