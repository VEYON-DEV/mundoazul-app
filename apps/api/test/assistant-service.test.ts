import 'reflect-metadata';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiModels } from '../src/ai/models.js';
import type { JuegoService } from '../src/juego/juego.service.js';
import type { MeService } from '../src/me/me.service.js';

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock('ai', async (original) => ({ ...await original<typeof import('ai')>(), streamText: generate }));
import { AsistenteService } from '../src/asistente/asistente.service.js';

function service() {
  return new AsistenteService(
    { providers: ['primary', 'backup'], model: (name: string) => name } as unknown as AiModels,
    { today: async () => ({ challenges: [], notices: [] }) } as unknown as JuegoService,
    { get: async () => ({ profile: { nickname: 'Diego' } }) } as unknown as MeService,
  );
}
const request = { text: 'Quiero moverme', history: [] };
function result(parts: unknown[]) {
  return { fullStream: (async function* () { for (const part of parts) yield part; })() };
}
beforeEach(() => generate.mockReset());

describe('turnos progresivos del asistente', () => {
  it('el contexto de acompañamiento restringe las tools y tampoco emite una acción inyectada', async () => {
    generate.mockReturnValue(result([{ type: 'tool-result', toolCallId: 'visit', output: { navigation: { kind: 'activity', activityId: 'rutina' } } }]));
    const events = [];
    for await (const event of service().stream('a', { ...request, screen: 'companion:whatsapp' }, new AbortController().signal)) events.push(event);
    expect(events.some((event) => event.type === 'action')).toBe(false);
    expect(events.at(-1)?.type).toBe('error');
    const options = generate.mock.calls[0]![0];
    expect(Object.keys(options.tools).sort()).toEqual(['phone_guide','runtime_load_skill']);
    await options.tools.runtime_load_skill.execute({ skillKey: 'phone-guidance' }, { toolCallId: 'test', messages: [] });
    options.onStepFinish();
    expect(await options.tools.phone_guide.execute({ task: 'message' }, { toolCallId: 'test', messages: [] })).toMatchObject({ ok: true });
  });
  it('entrega la primera frase antes de terminar la generación y propaga cancelar', async () => {
    let reachedEnd = false;
    generate.mockReturnValue({ fullStream: (async function* () {
      yield { type: 'text-delta', text: 'Hola. ' };
      reachedEnd = true;
      yield { type: 'text-delta', text: 'Vamos.' };
    })() });
    const abort = new AbortController();
    const stream = service().stream('a', request, abort.signal);
    expect(await stream.next()).toEqual({ done: false, value: { type: 'text', delta: 'Hola. ' } });
    expect(reachedEnd).toBe(false);
    abort.abort();
    expect(generate.mock.calls[0]![0].abortSignal.aborted).toBe(true);
    expect((await stream.next()).done).toBe(true);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('solo cambia de proveedor antes de emitir contenido', async () => {
    generate.mockReturnValueOnce(result([{ type: 'error' }]))
      .mockReturnValueOnce(result([{ type: 'text-delta', text: 'Aquí estoy.' }]));
    const events = [];
    for await (const event of service().stream('a', request, new AbortController().signal)) events.push(event);
    expect(events).toEqual([{ type: 'text', delta: 'Aquí estoy.' }, { type: 'done' }]);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('una navegación válida sin texto termina sin mostrar un error después de abrir el destino', async () => {
    generate.mockReturnValue(result([{ type: 'tool-result', toolCallId: 'visit', output: { navigation: { kind: 'activity', activityId: 'rutina' } } }]));
    const events = [];
    for await (const event of service().stream('a', request, new AbortController().signal)) events.push(event);
    expect(events.map((event) => event.type)).toEqual(['action', 'done']);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it.each([
    { type: 'text-delta', text: 'Vamos.' },
    { type: 'tool-result', toolCallId: 'visit-1', output: { navigation: { kind: 'activity', activityId: 'rutina' } } },
  ])('no repite texto ni navegación en un proveedor alterno tras $type', async (part) => {
    generate.mockReturnValue(result([part, { type: 'error' }]));
    const events = [];
    for await (const event of service().stream('a', request, new AbortController().signal)) events.push(event);
    expect(events.at(-1)?.type).toBe('error');
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('admite un turno por usuario y libera la plaza al cerrar el flujo', async () => {
    generate.mockImplementation(() => result([{ type: 'text-delta', text: 'Hola.' }]));
    const instance = service();
    const signal = new AbortController().signal;
    const first = instance.stream('a', request, signal);
    await first.next();
    await expect(instance.stream('a', request, signal).next()).rejects.toThrow('Estoy terminando otro pedido');
    await first.return(undefined);
    const next = instance.stream('a', request, signal);
    expect((await next.next()).value?.type).toBe('text');
    await next.return(undefined);
  });
});
