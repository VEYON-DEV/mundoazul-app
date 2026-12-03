import { describe, expect, it } from 'vitest';
import { agentTurnRequestSchema } from '../src/agent-runtime.js';

const cameraFrame = { mediaType: 'image/jpeg', data: '/9g=', width: 1280, height: 720 };
const request = {
  clientTurnId: '10000000-0000-4000-8000-000000000001', text: '¿Qué es esto?',
  surface: 'app', screen: '/camara', clientCapabilities: { camera: 1 }, cameraFrame,
};

describe('foto de cámara en el turno del avatar', () => {
  it('admite la foto en la app con la capacidad declarada', () => {
    expect(agentTurnRequestSchema.parse(request)).toEqual(request);
  });

  it.each([
    { clientCapabilities: undefined },
    { clientCapabilities: { camera: 0 } },
    { surface: 'companion' },
    { surface: 'observation' },
    { screen: '/hoy' },
    { screen: undefined },
    { observation: {} },
    { cameraFrame: [cameraFrame, cameraFrame] },
    { cameraFrame: { ...cameraFrame, mediaType: 'image/png' } },
    { cameraFrame: { ...cameraFrame, data: 'not base64!' } },
    { cameraFrame: { ...cameraFrame, data: 'AAAA=' } },
    { cameraFrame: { ...cameraFrame, data: 'A'.repeat(800_004) } },
  ])('rechaza un pedido incompatible (%#)', invalid => {
    expect(agentTurnRequestSchema.safeParse({ ...request, ...invalid }).success).toBe(false);
  });
});
