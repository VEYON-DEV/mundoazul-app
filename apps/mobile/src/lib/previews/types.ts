import type { Camera, Scene } from 'three';

// Enough pixels for the 124 dp shop showcase on xxhdpi screens. At most
// 64 decoded RGBA images occupy 36 MiB; renders still run one at a time.
export const PREVIEW_SIZE = 384;

export interface SceneCapture {
  visible: boolean;
  soloContexto: boolean;
  persistir: boolean;
}

/** A disposable, independently built scene; never borrow the live world's objects. */
export interface PreviewSource {
  key: string;
  /** Match the owning live scene's tone mapping (avatar 1.05, world 1.0). */
  exposure?: number;
  size?: { width: number; height: number };
  shadows?: boolean;
  /** Scene captures use persistent storage and prioritize the visible header. */
  escena?: true | SceneCapture;
  create(): { scene: Scene; camera: Camera; dispose(): void };
}

export interface SceneFileLease {
  destination: string;
  uri: string | null;
  release(): void;
}

export interface PreviewState {
  uri: string | null;
  pending: boolean;
  unavailable: boolean;
}
