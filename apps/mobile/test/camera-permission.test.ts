import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ check: vi.fn(), request: vi.fn() }));
vi.mock('expo', () => ({ requireNativeView: () => null, requireOptionalNativeModule: () => ({}) }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' }, PermissionsAndroid: {
  check: mocks.check, request: mocks.request, PERMISSIONS: { CAMERA: 'camera' }, RESULTS: { GRANTED: 'granted' },
} }));
import { askCamera } from '../modules/smart-camera';
const why = { title: '¿Lo hacemos juntos?', message: 'Opcional y local.' };
beforeEach(() => { vi.resetAllMocks(); });

describe('permiso de cámara de rutina', () => {
  it('un permiso ya concedido no abre otra Activity ni interrumpe la explicación', async () => {
    mocks.check.mockResolvedValue(true);
    expect(await askCamera(why)).toBe(true);
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it('pregunta al sistema cuando falta y respeta el rechazo', async () => {
    mocks.check.mockResolvedValue(false);
    mocks.request.mockResolvedValue('denied');
    expect(await askCamera(why)).toBe(false);
    expect(mocks.request).toHaveBeenCalledOnce();
  });
  it('un fallo nativo no deja una promesa rechazada sin aviso', async () => {
    mocks.check.mockRejectedValue(new Error('native unavailable'));
    expect(await askCamera(why)).toBe(false);
  });
});
