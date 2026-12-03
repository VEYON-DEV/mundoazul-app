import { CAMERA_FRAME_MAX_BASE64, cameraFrameSchema, type AgentTurnRequest, type CameraFrame } from '@mundoazul/shared';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { isCacheImage } from '../avatar-photo/file-policy';

export type CaptureCameraFrame = () => Promise<{ uri: string; width: number; height: number } | null>;
export interface PendingTurnCamera {
  take(): Promise<CameraFrame | undefined>;
  discard(): void;
}

export function cameraTurnFields(screen: string, capabilities: NonNullable<AgentTurnRequest['clientCapabilities']>, cameraFrame?: CameraFrame) {
  const offered = cameraFrame ? { ...capabilities, camera: 1 as const } : capabilities;
  return {
    screen,
    ...(cameraFrame ? { cameraFrame } : {}),
    ...(Object.keys(offered).length ? { clientCapabilities: offered } : {}),
  };
}

const CAPTURE_MS = 2500;
const MAX_SIDE = 1280;
const JPEG_QUALITIES = [0.7, 0.5, 0.3];

function deleteTemporary(uri: string) {
  try {
    if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
    else if (uri.startsWith('file:') && isCacheImage(uri, Paths.cache.uri)) {
      const file = new File(uri);
      if (file.exists) file.delete();
    }
  } catch { /* A native cache failure must not interrupt the voice turn or the other deletions. */ }
}

async function captureFrame(capture: CaptureCameraFrame, signal: AbortSignal): Promise<CameraFrame | undefined> {
  const source = await capture();
  if (!source) return;
  const files = new Set([source.uri]);
  let context: ReturnType<typeof ImageManipulator.manipulate> | undefined;
  let image: Awaited<ReturnType<NonNullable<typeof context>['renderAsync']>> | undefined;
  try {
    if (signal.aborted || !Number.isInteger(source.width) || !Number.isInteger(source.height)
      || Math.min(source.width, source.height) < 1) return;
    context = ImageManipulator.manipulate(source.uri);
    if (Math.max(source.width, source.height) > MAX_SIDE) {
      context.resize(source.width >= source.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    }
    image = await context.renderAsync();
    for (const compress of JPEG_QUALITIES) {
      if (signal.aborted) return;
      const output = await image.saveAsync({ format: SaveFormat.JPEG, base64: true, compress });
      files.add(output.uri);
      if (signal.aborted) return;
      const data = output.base64;
      if (!data || data.length > CAMERA_FRAME_MAX_BASE64) continue;
      if (Math.max(output.width, output.height) > MAX_SIDE) return;
      const parsed = cameraFrameSchema.safeParse({ mediaType: 'image/jpeg', data, width: output.width, height: output.height });
      if (parsed.success) return parsed.data;
    }
  } finally {
    try { image?.release(); } catch { /* Continue with the remaining native resources. */ }
    try { context?.release(); } catch { /* Continue with all temporary files. */ }
    for (const uri of files) deleteTemporary(uri);
  }
}

/** Starts at the speech boundary. A late native result still runs through cleanup. */
export function startTurnCamera(capture: CaptureCameraFrame): PendingTurnCamera {
  const abort = new AbortController();
  let frame: CameraFrame | undefined;
  const discard = () => { frame = undefined; abort.abort(); };
  const deadline = setTimeout(discard, CAPTURE_MS);
  const stopped = new Promise<void>(resolve => abort.signal.addEventListener('abort', () => resolve(), { once: true }));
  const work = captureFrame(capture, abort.signal).then(result => {
    if (!abort.signal.aborted) frame = result;
  }, () => {});
  const finished = Promise.race([stopped, work]).finally(() => clearTimeout(deadline));
  return {
    discard,
    async take() {
      await finished;
      const result = frame;
      discard();
      return result;
    },
  };
}
