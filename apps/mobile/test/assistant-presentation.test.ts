import { describe, expect, it, vi } from 'vitest';
import type { AgentEvent } from '@mundoazul/shared';
import { presentAssistant, type AssistantPresentation } from '../src/lib/voice/assistant-presentation';
import { AgentPlaybackLedger } from '../src/lib/voice/agent-playback';
import { ConversationLedger } from '../src/lib/voice/conversation-ledger';
import { ASSISTANT_HIDDEN, type AssistantState } from '../src/lib/voice/assistant-state';

const metadata: Extract<AgentEvent, { type: 'turn' }> = { type: 'turn', created: true, status: 'active',
  turnId: '12345678-1234-4234-8234-123456789abc', conversationId: '12345678-1234-4234-8234-123456789abd', generation: 1, runtimeDigest: null };
function presentation() {
  let visible: AssistantState = { ...ASSISTANT_HIDDEN, phase: 'answer', reply: 'Respuesta que quiero conservar.', finished: true };
  const changes: AssistantState[] = [];
  const ports: AssistantPresentation = {
    generation: { current: 7 }, hide: { current: null }, playback: new AgentPlaybackLedger(), ledger: new ConversationLedger(),
    speaker: { speak: vi.fn(async () => true), stop: vi.fn(), last: '', cancellationVersion: 0 }, guidance: () => false, reader: () => true,
    setState: value => { visible = typeof value === 'function' ? value(visible) : value; changes.push(visible); },
    record: vi.fn(), error: vi.fn(), backgroundAnnounced: vi.fn(), navigate: vi.fn(),
  };
  return { ports, changes, visible: () => visible };
}
async function* done(): AsyncGenerator<AgentEvent> { yield { type: 'done' }; }

describe('background presentation admission and user priority', () => {
  it('offers a follow-up only after actual speech settles, never just after generation',async()=>{
    const state=presentation(),ready=vi.fn();state.ports.readyForReply=ready;
    let finish!:(played:boolean)=>void;
    state.ports.speaker.speak=vi.fn(()=>new Promise<boolean>(resolve=>{finish=resolve;}));
    async function* answer():AsyncGenerator<AgentEvent>{yield metadata;yield {type:'text',delta:'Qué bonito día.'};yield {type:'done'};}
    const playing=presentAssistant(answer(),{text:'Hola',generation:7,controller:new AbortController()},state.ports);
    await vi.waitFor(()=>expect(state.ports.speaker.speak).toHaveBeenCalled());expect(ready).not.toHaveBeenCalled();
    finish(true);await playing;expect(ready).toHaveBeenCalledTimes(1);
  });
  it.each(['failed','cancelled','action','background'] as const)('does not offer automatic listening after %s',async(kind)=>{
    const state=presentation(),ready=vi.fn();state.ports.readyForReply=ready;
    state.ports.speaker.speak=vi.fn(async()=>{if(kind==='cancelled')Object.defineProperty(state.ports.speaker,'cancellationVersion',{value:1});return kind!=='failed';});
    async function* answer():AsyncGenerator<AgentEvent>{
      yield metadata;yield {type:'text',delta:'Aquí estoy.'};
      if(kind==='action')yield {type:'action',id:'open',target:{kind:'screen',screen:'mundo'}};
      yield {type:'done'};
    }
    await presentAssistant(answer(),{text:'Hola',generation:7,controller:new AbortController(),background:kind==='background'},state.ports);
    expect(ready).not.toHaveBeenCalled();
  });
  it('keeps the previous card and generation untouched when no delivery is admitted', async () => {
    const state = presentation();
    expect(await presentAssistant(done(), { text: '', generation: 7, controller: new AbortController(), background: true }, state.ports)).toBe(true);
    expect(state.changes).toEqual([]); expect(state.ports.generation.current).toBe(7);
    expect(state.ports.speaker.stop).not.toHaveBeenCalled(); expect(state.ports.record).not.toHaveBeenCalled();
    expect(state.visible().reply).toBe('Respuesta que quiero conservar.');
  });
  it('never stops unrelated speech or clears a card on a failed, unannounced probe', async () => {
    const state = presentation(), controller = new AbortController();
    async function* failed(): AsyncGenerator<AgentEvent> { throw new Error('network unavailable'); }
    expect(await presentAssistant(failed(), { text: '', generation: 7, controller, background: true }, state.ports)).toBe(false);
    expect(controller.signal.aborted).toBe(true);
    expect(state.changes).toEqual([]); expect(state.ports.generation.current).toBe(7);
    expect(state.ports.speaker.stop).not.toHaveBeenCalled(); expect(state.ports.record).not.toHaveBeenCalled();
    expect(state.ports.error).not.toHaveBeenCalled();
  });
  it('cannot take presentation ownership after a newer user action', async () => {
    const state = presentation();
    async function* late(): AsyncGenerator<AgentEvent> { state.ports.generation.current++; yield metadata; yield { type: 'done' }; }
    await presentAssistant(late(), { text: '', generation: 7, controller: new AbortController(), background: true }, state.ports);
    expect(state.changes).toEqual([]); expect(state.ports.backgroundAnnounced).not.toHaveBeenCalled();
  });
  it('claims generation and presentation only after a created turn, with no synthetic user history', async () => {
    const state = presentation();
    async function* ready(): AsyncGenerator<AgentEvent> { yield metadata; yield { type: 'text', delta: 'Tu preparación está lista.' }; yield { type: 'done' }; }
    expect(await presentAssistant(ready(), { text: '', generation: 7, controller: new AbortController(), background: true }, state.ports)).toBe(true);
    expect(state.ports.generation.current).toBe(8); expect(state.ports.backgroundAnnounced).toHaveBeenCalledOnce();
    expect(state.changes[0]?.phase).toBe('thinking'); expect(state.visible()).toMatchObject({ reply: 'Tu preparación está lista.', finished: true });
    expect(state.ports.ledger.request('Siguiente').history).toEqual([]);
  });
});
