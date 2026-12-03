import * as THREE from 'three';
import { PreviewResources } from './resources';
import { PREVIEW_SIZE, type PreviewSource } from './types';

let renderer: THREE.WebGLRenderer | null = null;
const resources = new PreviewResources();

export async function renderPreview(source: PreviewSource, _persistentUri?: string): Promise<string> {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(PREVIEW_SIZE, PREVIEW_SIZE, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
  }
  const { width, height } = source.size ?? { width: PREVIEW_SIZE, height: PREVIEW_SIZE };
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = Boolean(source.shadows);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const frame = source.create();
  let releaseResources: (() => void) | undefined;
  try {
    releaseResources = resources.isolate(frame.scene);
    renderer.toneMappingExposure = source.exposure ?? 1.05;
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(frame.scene, frame.camera);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    try { releaseResources?.(); } finally { frame.dispose(); }
  }
}

export async function closePreviewRenderer(): Promise<void> {
  resources.dispose();
  renderer?.dispose();
  renderer?.forceContextLoss();
  renderer = null;
}

/** Browser thumbnails are bounded data URLs, with no filesystem allocation. */
export function removePreview(_uri: string): void {}

export function acquireSceneFile(_key: string): null { return null; }
