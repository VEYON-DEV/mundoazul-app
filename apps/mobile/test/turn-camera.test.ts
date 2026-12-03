import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { agentTurnRequestSchema } from '@mundoazul/shared';
import { cameraTurnFields, startTurnCamera } from '../src/lib/voice/turn-camera';
import { useTurnCamera } from '../src/lib/voice/use-turn-camera';
import { streamAgentTurn } from '../src/lib/voice/assistant-stream';
import { probarHook } from './letters-hook-harness';

const cameraUri = 'file:///cache/Camera/frame.jpg';
const firstUri = 'file:///cache/ImageManipulator/first.jpg';
const finalUri = 'file:///cache/ImageManipulator/final.jpg';
const photo = { uri: cameraUri, width: 3024, height: 4032 };
const jpeg = { uri: finalUri, width: 960, height: 1280, base64: '/9g=' };
const mocks = vi.hoisted(() => ({
  deleteFile: vi.fn(),
  resize: vi.fn(),
  render: vi.fn(),
  save: vi.fn(),
  releaseImage: vi.fn(),
  releaseContext: vi.fn(),
}));
vi.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    exists = true;
    constructor(readonly uri: string) {}
    delete() { mocks.deleteFile(this.uri); }
  },
}));
vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: () => ({
    resize: mocks.resize, renderAsync: mocks.render, release: mocks.releaseContext,
  }) },
}));

function cameraView() { return { takePictureAsync: vi.fn(async () => photo) }; }
afterEach(() => { vi.resetAllMocks(); vi.useRealTimers(); });

describe('foto del turno desde CameraView', () => {
  it('solo captura con una vista registrada y el desregistro viejo respeta el actual', async () => {
    const mounted = await probarHook(() => useTurnCamera(true));
    const front = cameraView(), back = cameraView();
    let releaseFront!: () => void, releaseBack!: () => void;
    try {
      expect(mounted.actual().camaraActiva).toBe(false);
      expect(mounted.actual().startCameraCapture()).toBeUndefined();
      await act(async () => { releaseFront = mounted.actual().registrarCamara(front.takePictureAsync); });
      await act(async () => { releaseBack = mounted.actual().registrarCamara(back.takePictureAsync); });
      await act(async () => releaseFront());
      expect(mounted.actual().camaraActiva).toBe(true);
      const pending = mounted.actual().startCameraCapture()!;
      await act(async () => releaseBack());
      expect(await pending.take()).toBeUndefined();
      expect(back.takePictureAsync).toHaveBeenCalledOnce();
      expect(front.takePictureAsync).not.toHaveBeenCalled();
      expect(mounted.actual().camaraActiva).toBe(false);
      expect(mounted.actual().startCameraCapture()).toBeUndefined();
    } finally {
      await mounted.desmontar();
      vi.unstubAllGlobals();
    }
  });

  it('no captura si la API no anunció la cámara, aunque esté registrada', async () => {
    const mounted = await probarHook(() => useTurnCamera(false));
    const camera = cameraView();
    try {
      await act(async () => { mounted.actual().registrarCamara(camera.takePictureAsync); });
      expect(mounted.actual().camaraActiva).toBe(true);
      expect(mounted.actual().startCameraCapture()).toBeUndefined();
      expect(camera.takePictureAsync).not.toHaveBeenCalled();
    } finally {
      await mounted.desmontar();
      vi.unstubAllGlobals();
    }
  });

  it('comprime en JPEG, entrega un solo frame por turno y elimina todos los temporales', async () => {
    const camera = cameraView();
    mocks.render.mockResolvedValue({ saveAsync: mocks.save, release: mocks.releaseImage });
    mocks.save.mockResolvedValueOnce({ ...jpeg, uri: firstUri, base64: 'A'.repeat(800_004) }).mockResolvedValueOnce(jpeg);
    const pending = startTurnCamera(camera.takePictureAsync);
    const frame = await pending.take();
    expect(await pending.take()).toBeUndefined();
    expect(camera.takePictureAsync).toHaveBeenCalledOnce();
    expect(mocks.resize).toHaveBeenCalledExactlyOnceWith({ height: 1280 });
    expect(mocks.save).toHaveBeenNthCalledWith(1, { base64: true, format: 'jpeg', compress: 0.7 });
    expect(mocks.save).toHaveBeenNthCalledWith(2, { base64: true, format: 'jpeg', compress: 0.5 });
    expect(mocks.deleteFile.mock.calls.flat()).toEqual([cameraUri, firstUri, finalUri]);
    expect(mocks.releaseImage).toHaveBeenCalledOnce();
    expect(mocks.releaseContext).toHaveBeenCalledOnce();

    const wire = vi.fn<typeof fetch>(async () => new Response('data: {"type":"done"}\n\n'));
    const request = agentTurnRequestSchema.parse({
      clientTurnId: '10000000-0000-4000-8000-000000000001', surface: 'app', text: '¿Qué ves?',
      ...cameraTurnFields('/camara', { notebookViews: 1 }, frame),
    });
    for await (const _event of streamAgentTurn(request, { text: request.text, history: [] },
      { fetcher: wire, baseUrl: 'https://fake.invalid', web: false }, new AbortController().signal)) { /* consume the fake stream */ }
    expect(JSON.parse(String(wire.mock.calls[0]?.[1]?.body))).toMatchObject({
      screen: '/camara', clientCapabilities: { camera: 1, notebookViews: 1 },
      cameraFrame: { mediaType: 'image/jpeg', width: 960, height: 1280, data: jpeg.base64 },
    });
  });

  it('envía solo texto si falla la captura o no hay una registrada', async () => {
    const camera = cameraView();
    camera.takePictureAsync.mockRejectedValueOnce(new Error('camera error'));
    expect(cameraTurnFields('/camara', {}, await startTurnCamera(camera.takePictureAsync).take())).toEqual({ screen: '/camara' });
    expect(cameraTurnFields('/hoy', { notebookViews: 1 })).toEqual({ screen: '/hoy', clientCapabilities: { notebookViews: 1 } });
    expect(camera.takePictureAsync).toHaveBeenCalledOnce();
  });

  it('limpia el original si falla la manipulación', async () => {
    mocks.render.mockRejectedValueOnce(new Error('manipulator error'));
    expect(await startTurnCamera(cameraView().takePictureAsync).take()).toBeUndefined();
    expect(mocks.deleteFile).toHaveBeenCalledExactlyOnceWith(cameraUri);
    expect(mocks.releaseContext).toHaveBeenCalledOnce();
  });

  it('vence a los 2,5 s y limpia la resolución nativa tardía', async () => {
    vi.useFakeTimers();
    let finish!: (source: typeof photo) => void;
    const camera = cameraView();
    camera.takePictureAsync.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const pending = startTurnCamera(camera.takePictureAsync);
    const frame = pending.take();
    await vi.advanceTimersByTimeAsync(2500);
    expect(await frame).toBeUndefined();
    finish(photo);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.deleteFile).toHaveBeenCalledExactlyOnceWith(cameraUri);
    expect(mocks.render).not.toHaveBeenCalled();
  });

  it('descarta resultados en vuelo al cerrar la cámara y limpia original y salida', async () => {
    let finish!: (output: typeof jpeg) => void;
    mocks.render.mockResolvedValue({ saveAsync: mocks.save, release: mocks.releaseImage });
    mocks.save.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const pending = startTurnCamera(cameraView().takePictureAsync);
    await vi.waitFor(() => expect(mocks.save).toHaveBeenCalledOnce());
    pending.discard();
    expect(await pending.take()).toBeUndefined();
    finish(jpeg);
    await vi.waitFor(() => expect(mocks.deleteFile.mock.calls.flat()).toEqual([cameraUri, finalUri]));
  });
});
