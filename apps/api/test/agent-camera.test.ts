import { BadRequestException, Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AgentTurnRequest } from '@mundoazul/shared';
import { AgentConversationEngine } from '../src/agent-runtime/engine/conversation-engine.js';
import { AgentConversationController } from '../src/agent-runtime/http/conversation.controller.js';
import { runAgentTurn, type AgentExecution } from '../src/agent-runtime/engine/agent.js';
import { CAMERA_ALREADY_LOOKED, CAMERA_FRAME_MISSING, CAMERA_HISTORY, CAMERA_UNAVAILABLE, prepareTurnCamera } from '../src/agent-runtime/engine/camera-tool.js';
import { TurnGuides } from '../src/agent-runtime/engine/guides.js';
import { ToolImageResult, type StepModel, type StepRequest } from '../src/agent-runtime/engine/model.js';
import { placeOf } from '../src/agent-runtime/engine/place.js';
import { decodeTurnPhoto, InvalidTurnPhoto } from '../src/agent-runtime/engine/turn-photo.js';
import { validateBegin } from '../src/agent-runtime/conversation/validation.js';
import { AgentActivityStore } from '../src/agent-runtime/postgres/activity.js';

import { cameraFrame, jpeg } from './fixtures/camera-frame.js';

const request: AgentTurnRequest = {
  clientTurnId: '10000000-0000-4000-8000-000000000001', text: '¿Qué ves?', screen: '/camara',
  surface: 'app', clientCapabilities: { camera: 1 }, cameraFrame,
};
const noCamera = { clientTurnId: request.clientTurnId, text: request.text, screen: request.screen, surface: 'app' as const };
const signal = new AbortController().signal;
const identity = { userId: 'test-user', sessionId: 'test-session' };
const session = { user: { id: identity.userId }, session: { id: identity.sessionId } } as never;

it.each([[true, true], [true, false], [false, true]])('anuncia cámara según el modelo de conversación (%#)', async (images, toolResultImages) => {
  const controller = new AgentConversationController({
    env: {}, runtime: { readForTurn: vi.fn(async () => ({})) },
    models: { create: () => ({ images, toolResultImages }) },
  } as never);
  expect((await controller.capabilities(session)).camera).toBe(images && toolResultImages ? 1 : undefined);
});

describe('admisión de la foto', () => {
  it('valida JPEG completo, dimensiones declaradas y presupuesto de píxeles', () => {
    expect(decodeTurnPhoto(cameraFrame).data()).toEqual(Buffer.from(jpeg, 'base64'));
    const oversized = Buffer.from(jpeg, 'base64');
    const sof = oversized.indexOf(Buffer.from([0xff, 0xc0]));
    oversized.writeUInt16BE(2000, sof + 5);
    oversized.writeUInt16BE(2000, sof + 7);
    const invalid = [
      { ...cameraFrame, data: 'AAAA' },
      { ...cameraFrame, data: '/9g=' },
      { ...cameraFrame, width: 65 },
      { ...cameraFrame, data: oversized.toString('base64'), width: 2000, height: 2000 },
      { ...cameraFrame, data: Buffer.concat([Buffer.from(jpeg, 'base64'), Buffer.from(jpeg, 'base64')]).toString('base64') },
    ];
    for (const frame of invalid) expect(() => decodeTurnPhoto(frame)).toThrow(InvalidTurnPhoto);
  });

  it('devuelve 400 antes de tocar el turno y traza solo el código', () => {
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    try {
      const lookup = vi.fn();
      const engine = new AgentConversationEngine({ conversations: { lookup } } as never, async () => '', vi.fn());
      const controller = new AgentConversationController({ engine } as never);
      const stream = (body: unknown) => controller.stream(session, body, {} as never, {} as never);
      expect(() => stream({ ...request, text: 'a'.repeat(8001) })).toThrow(BadRequestException);
      expect(warn).not.toHaveBeenCalled();
      expect(() => stream({ ...request, cameraFrame: { ...cameraFrame, data: 'AAAA' } })).toThrow(BadRequestException);
      expect(() => stream({ ...request, cameraFrame: { ...cameraFrame, width: jpeg } })).toThrow(
        expect.not.objectContaining({ message: expect.stringContaining(jpeg) }));
      expect(() => stream({ ...request, clientCapabilities: undefined })).toThrow(BadRequestException);
      expect(warn.mock.calls).toEqual(Array.from({ length: 3 }, () => ['camera.frame_rejected', 'AgentConversationController']));
      expect(lookup).not.toHaveBeenCalled();
    } finally { warn.mockRestore(); }
  });

  it('la huella ignora la foto y su capacidad, y conserva los campos previos', () => {
    expect(validateBegin(request)).toBe(validateBegin(noCamera));
    const withNotebook = { ...noCamera, clientCapabilities: { notebookViews: 1 } };
    expect(validateBegin({ ...request, clientCapabilities: { camera: 1, notebookViews: 1 } } as AgentTurnRequest)).toBe(validateBegin(withNotebook));
    expect(validateBegin({ ...request, text: 'Otro pedido' })).not.toBe(validateBegin(noCamera));
  });
});

function turn(step: StepModel['step'], withFrame = true, toolResultImages = true, onCameraScreen = true) {
  const model = { provider: 'fake', model: 'fake', images: true, toolResultImages, step };
  const trace = { record: vi.fn() };
  const camera = prepareTurnCamera(onCameraScreen, withFrame ? { ...cameraFrame, image: decodeTurnPhoto(cameraFrame) } : undefined, model, trace);
  const complete = vi.fn<AgentExecution['complete']>(async () => {});
  const execution: AgentExecution = { model, trace, signal, complete, internalEvent: false, instructions: 'Contesta.',
    context: camera.note, messages: [{ role: 'user', content: request.text }], tools: camera.tool ? [camera.tool] : [],
    history: [], guides: new TurnGuides([], []), admit: async (_step, ordinal) => String(ordinal),
    available: async () => true, fence: async () => {}, pressure: async () => {}, fail: async () => {}, delta: async () => {},
    invoke: (_step, _input, execute) => execute() };
  return { execution, complete, trace, camera };
}

describe('mirar_camara en el motor', () => {
  it('envía la imagen solo tras mirar, guarda el marcador y produce solo texto en la segunda llamada', async () => {
    const requests: StepRequest[] = [];
    const setup = turn(async (input, _signal, delta) => {
      requests.push(input);
      if (requests.length < 3) return { usage: {}, toolCalls: [{ id: String(requests.length), name: 'mirar_camara', input: {} }] };
      await delta('Ya vi.'); return { usage: {}, toolCalls: [] };
    });
    await runAgentTurn(setup.execution);
    expect(requests[0]?.tools.find(tool => tool.name === 'mirar_camara')?.parameters)
      .toMatchObject({ type: 'object', properties: {}, additionalProperties: false });
    expect(requests[0]?.messages.every(message => !message.image)).toBe(true);
    expect(requests[0]?.exchanges).toEqual([]);
    const live = requests[1]?.exchanges[0]?.result;
    expect(live).toBeInstanceOf(ToolImageResult);
    expect((live as ToolImageResult).image().data()).toEqual(Buffer.from(jpeg, 'base64'));
    expect((live as ToolImageResult).text).toContain('64 × 64');
    expect(requests[2]?.exchanges.map(exchange => exchange.result)).toEqual([live, expect.objectContaining({ text: CAMERA_ALREADY_LOOKED })]);
    expect(setup.complete.mock.calls.map(([, exchange]) => exchange.result)).toEqual([CAMERA_HISTORY, CAMERA_ALREADY_LOOKED]);
    expect(setup.trace.record.mock.calls.filter(([kind]) => String(kind).startsWith('camera.')))
      .toEqual([['camera.frame_attached', {}], ['camera.looked', {}]]);
    expect(JSON.stringify({ requests, saved: setup.complete.mock.calls, trace: setup.trace.record.mock.calls })).not.toContain(jpeg);
  });

  it('conserva la foto en la recuperación de un paso vacío', async () => {
    const step = vi.fn<StepModel['step']>(async (_input, _signal, delta) => {
      if (step.mock.calls.length === 1) return { usage: {}, toolCalls: [{ id: 'look', name: 'mirar_camara', input: {} }] };
      if (step.mock.calls.length === 3) await delta('Ya vi.');
      return { usage: {}, toolCalls: [] };
    });
    await runAgentTurn(turn(step).execution);
    const image = step.mock.calls[1]?.[0].exchanges[0]?.result;
    expect(image).toBeInstanceOf(ToolImageResult);
    expect(step.mock.calls[2]?.[0].exchanges[0]?.result).toBe(image);
    expect(step).toHaveBeenCalledTimes(3);
  });

  it('conserva la misma foto después de ejecutar otra herramienta', async () => {
    const step = vi.fn<StepModel['step']>(async (_input, _signal, delta) => {
      if (step.mock.calls.length === 1) return { usage: {}, toolCalls: [{ id: 'look', name: 'mirar_camara', input: {} }] };
      if (step.mock.calls.length === 2) return { usage: {}, toolCalls: [{ id: 'recall', name: 'recordar', input: {} }] };
      await delta('Ya vi.'); return { usage: {}, toolCalls: [] };
    });
    const { execution } = turn(step);
    const recall = { ...execution.tools[0]!, declaration: { ...execution.tools[0]!.declaration, name: 'recordar' },
      execute: async () => ({ memory: 'Le gusta leer.' }) };
    await runAgentTurn({ ...execution, tools: [...execution.tools, recall] });
    const image = step.mock.calls[1]?.[0].exchanges[0]?.result;
    expect(image).toBeInstanceOf(ToolImageResult);
    expect(step.mock.calls[2]?.[0].exchanges[0]?.result).toBe(image);
    expect(step.mock.calls[2]?.[0].exchanges[1]?.result).toEqual({ memory: 'Le gusta leer.' });
  });

  it('rechaza claves sobrantes sin consumir la foto', async () => {
    const { camera, trace } = turn(vi.fn());
    const tool = camera.tool!;
    const call = { id: 'a', name: 'mirar_camara', input: { otro: true } };
    expect(await tool.execute(call, signal)).toMatch(/Puedes corregir la llamada/);
    expect(trace.record.mock.calls).toEqual([['camera.frame_attached', {}]]);
    expect(await tool.execute({ ...call, input: {} }, signal)).toBeInstanceOf(ToolImageResult);
  });

  it.each([
    [false, true, true, CAMERA_FRAME_MISSING],
    [true, false, true, CAMERA_UNAVAILABLE],
    [true, true, true, ''],
    [false, true, false, ''],
  ] as const)('puede contestar sin mirar (%#)', async (withFrame, supported, onCameraScreen, note) => {
    const step = vi.fn<StepModel['step']>(async (_request, _signal, delta) => { await delta('Hola.'); return { usage: {}, toolCalls: [] }; });
    const { execution, complete, trace } = turn(step, withFrame, supported, onCameraScreen);
    await runAgentTurn(execution);
    expect(step).toHaveBeenCalledOnce();
    const sent = step.mock.calls[0]![0];
    expect(sent.tools.some(tool => tool.name === 'mirar_camara')).toBe(withFrame && supported);
    expect(sent.context ?? '').toBe(note);
    expect(sent.instructions).toBe('Contesta.');
    expect(sent.messages.every(message => !message.image)).toBe(true);
    expect(sent.exchanges).toEqual([]);
    expect(trace.record).not.toHaveBeenCalledWith('camera.looked', {});
    expect(complete).not.toHaveBeenCalled();
  });

  it('describe la ruta real de la cámara en el contexto', () => {
    expect(placeOf('/camara', 'app')).toBe('en la app, en la cámara.');
  });
});

it('entrega a tool_inclusions la descripción JPEG y nunca los bytes', async () => {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => ({ rowCount: 1, rows: [{ id: 'input-id' }] }));
  const activity = new AgentActivityStore({
    connect: async () => ({ query, release: vi.fn() }),
  } as never);
  const image = new ToolImageResult(decodeTurnPhoto(cameraFrame), 'Foto JPEG: 64 × 64 píxeles.', CAMERA_HISTORY);
  await activity.recordInput(identity, { id: 'turn', generation: 1, contextEpoch: 1 } as never, 1, {
    exchanges: [{ call: { id: 'look', name: 'mirar_camara', input: {} }, activityId: 'activity', result: image }],
    instructions: 'Contesta.', messages: [], maxOutputTokens: 256, tools: [],
  }, 'digest');
  const inclusion = query.mock.calls.find(([sql]) => sql.includes('INSERT INTO agent_runtime.tool_inclusions'));
  expect(inclusion?.[1]?.[3]).toBe(JSON.stringify(image.text));
  expect(JSON.stringify(query.mock.calls)).not.toContain(jpeg);
});
