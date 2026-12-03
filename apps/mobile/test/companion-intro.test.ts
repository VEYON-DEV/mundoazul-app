import { describe, expect, it, vi } from 'vitest';
import { agentEventSchema, agentTurnRequestSchema, type AgentEvent, type AppOpenEvent } from '@mundoazul/shared';
import { AgentPlaybackLedger } from '../src/lib/voice/agent-playback';
import { consumeAssistantOutput } from '../src/lib/voice/assistant-output';
import { presentAssistant, type AssistantPresentation } from '../src/lib/voice/assistant-presentation';
import { ConversationLedger } from '../src/lib/voice/conversation-ledger';
import { ASSISTANT_HIDDEN, type AssistantState } from '../src/lib/voice/assistant-state';

const metadata: Extract<AgentEvent, { type: 'turn' }> = { type: 'turn', created: true, status: 'active',
  turnId: '12345678-1234-4234-8234-123456789abc', conversationId: '12345678-1234-4234-8234-123456789abd', generation: 1, runtimeDigest: null };
const open: AppOpenEvent = { type: 'app_open', id: '12345678-1234-4234-8234-123456789abe', app: 'YouTube', store: false };
const ports = (guidance: boolean, openApp?: (event: AppOpenEvent) => Promise<void>) => ({ signal: new AbortController().signal,
  playback: new AgentPlaybackLedger(), guidance, owns: () => true, audioVersion: () => 0, speak: vi.fn(async () => true),
  reply: vi.fn(), action: vi.fn(), generationDone: vi.fn(), ...(openApp ? { openApp } : {}) });

describe('abrir una app acompañando', () => {
  it('espera a que el celular la abra y mande su recibo antes de seguir con la respuesta', async () => {
    const order: string[] = [];
    async function* turn(): AsyncGenerator<AgentEvent> {
      yield metadata; yield agentEventSchema.parse(open) as AgentEvent; order.push('después'); yield { type: 'text', delta: 'Ya abrí YouTube.' }; yield { type: 'done' };
    }
    const openApp = vi.fn(async () => { order.push('abrir'); });
    expect((await consumeAssistantOutput(turn(), ports(true, openApp))).reply).toBe('Ya abrí YouTube.');
    expect(openApp).toHaveBeenCalledWith(open); expect(order).toEqual(['abrir', 'después']);
  });
  it('fuera de Acompañarme, o sin poder abrir apps, no hace nada y lo trata como un error', async () => {
    async function* turn(): AsyncGenerator<AgentEvent> { yield metadata; yield open; yield { type: 'done' }; }
    const openApp = vi.fn(async () => {});
    await expect(consumeAssistantOutput(turn(), ports(false, openApp))).rejects.toThrow('APP_LAUNCH_UNAVAILABLE');
    await expect(consumeAssistantOutput(turn(), ports(true))).rejects.toThrow('APP_LAUNCH_UNAVAILABLE');
    expect(openApp).not.toHaveBeenCalled();
  });
});

describe('el primer paso al salir de MundoAzul', () => {
  it('es un turno que inicia la app: sin texto, acompañando y con la meta', () => {
    const base = { clientTurnId: '12345678-1234-4234-8234-123456789abf', text: '', trigger: 'companion_start' as const,
      surface: 'companion' as const, companionGoal: 'YouTube: buscar recetas', clientCapabilities: { appLaunch: 1 as const } };
    expect(agentTurnRequestSchema.safeParse(base).success).toBe(true);
    expect(agentTurnRequestSchema.safeParse({ ...base, text: 'hola' }).success).toBe(false);
    expect(agentTurnRequestSchema.safeParse({ ...base, trigger: undefined }).success).toBe(false);
  });
  it('si falla antes de decir algo, se cierra sin mensaje de error: nadie le preguntó nada', async () => {
    let visible: AssistantState = ASSISTANT_HIDDEN;
    const error = vi.fn();
    const presentation: AssistantPresentation = { generation: { current: 3 }, hide: { current: null }, playback: new AgentPlaybackLedger(),
      ledger: new ConversationLedger(), speaker: { speak: vi.fn(async () => true), stop: vi.fn(), last: '', cancellationVersion: 0 },
      guidance: () => true, reader: () => false, setState: value => { visible = typeof value === 'function' ? value(visible) : value; },
      record: vi.fn(), error, backgroundAnnounced: vi.fn(), navigate: vi.fn() };
    async function* failing(): AsyncGenerator<AgentEvent> { yield metadata; throw new Error('red'); }
    expect(await presentAssistant(failing(), { text: '', generation: 3, controller: new AbortController(), quiet: true, ephemeral: true }, presentation)).toBe(false);
    expect(error).not.toHaveBeenCalled(); expect(visible).toEqual(ASSISTANT_HIDDEN);
    expect(await presentAssistant(failing(), { text: 'hola', generation: 3, controller: new AbortController() }, presentation)).toBe(false);
    expect(error).toHaveBeenCalledOnce();
  });
});
