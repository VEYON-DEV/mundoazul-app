import { z } from 'zod';
import { ToolImageResult, ToolTextResult, type LanguageImage, type StepModel, type StepTrace } from './model.js';
import { toolContract } from './tool-contract.js';

export interface TurnCameraFrame {
  readonly image: LanguageImage;
  readonly width: number;
  readonly height: number;
}

export const CAMERA_HISTORY = 'Miró la cámara en ese momento; esa foto ya no está.';
export const CAMERA_ALREADY_LOOKED = 'Ya miraste esta foto en este turno.';
export const CAMERA_UNAVAILABLE = 'Si la persona te pide mirar algo, dile que ahora no puedes ver por la cámara.';
export const CAMERA_FRAME_MISSING = 'La foto de este momento no llegó. Si la persona te pide mirar algo, dile que ahora no pudiste ver y pídele que lo intente de nuevo.';
const DESCRIPTION = 'Mira lo que la persona te muestra con la cámara de su celular. Úsala cuando necesita que veas lo que apunta (leer, reconocer o describir algo). Llama con `{}`. Devuelve la foto tomada al terminar de hablar o al enviar un mensaje escrito, con su ancho y alto. Puedes mirar una vez por turno. Una segunda llamada solo devuelve una nota de texto. La herramienta no guarda la foto.';

export function canLookThroughCamera(model: StepModel): boolean {
  return model.images === true && model.toolResultImages === true;
}

export function prepareTurnCamera(onCameraScreen: boolean, frame: TurnCameraFrame | undefined, model: StepModel, trace: StepTrace) {
  if (!onCameraScreen) return {};
  if (frame) trace.record('camera.frame_attached', {});
  if (!frame || !canLookThroughCamera(model)) {
    trace.record('camera.unavailable', {});
    return { note: frame ? CAMERA_UNAVAILABLE : CAMERA_FRAME_MISSING };
  }
  let pendingImage: LanguageImage | undefined = frame.image;
  const { width, height } = frame;
  const tool = toolContract('mirar_camara', DESCRIPTION, z.strictObject({}), {
    async execute(_call, signal) {
      signal.throwIfAborted();
      const image = pendingImage;
      if (!image) return new ToolTextResult(CAMERA_ALREADY_LOOKED);
      pendingImage = undefined;
      trace.record('camera.looked', {});
      return new ToolImageResult(image, `Foto JPEG: ${width} × ${height} píxeles.`, CAMERA_HISTORY);
    },
  });
  return { tool };
}
