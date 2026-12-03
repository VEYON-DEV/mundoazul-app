import type { AgentEvent, AppOpenEvent, AssistantTarget,ScreenHint } from '@mundoazul/shared';
import type { AgentPlaybackLedger, SpeechObservation } from './agent-playback';
import { SpeechPhrases } from './speech-phrases';

export class AssistantPublicFailure extends Error {}
export interface AssistantOutputPorts {
  signal: AbortSignal; playback: AgentPlaybackLedger; guidance: boolean; owns(): boolean;
  audioVersion(): number;
  speak(text: string, observation: SpeechObservation): Promise<boolean>;
  reply(text: string): void; action(id: string, target: AssistantTarget): void; generationDone(): void;
  generated?(delta: string): void; spoken?(phrase: string): void; admitted?(metadata: Extract<AgentEvent, { type: 'turn' }>): void;
  hint?(hint:ScreenHint):Promise<void>;
  /** Acompañando: abre la app pedida y envía su recibo; el modelo espera ese resultado. */
  openApp?(event:AppOpenEvent):Promise<void>;
}
/** Shared by user turns and background reentry. Only user-turn callers provide local-history callbacks. */
export async function consumeAssistantOutput(events: AsyncIterable<AgentEvent>, ports: AssistantOutputPorts) {
  const phrases = new SpeechPhrases(), actions = new Set<string>();
  const audio: Promise<void>[] = [];
  let reply = '', done = false, admitted = false;
  let audioVersion = ports.audioVersion();
  const own = () => { ports.signal.throwIfAborted(); if (!ports.owns()) throw new Error('stale_output'); };
  const say = (phrase: string) => {
    const evidence = ports.playback.phrase(phrase);
    // Three outstanding calls preserve Speaker's next-phrase preparation while bounding its queue.
    const predecessor = audio.length >= 3 ? audio[audio.length - 3]! : Promise.resolve();
    audio.push(predecessor.then(async () => {
      if (ports.signal.aborted || !ports.owns() || audioVersion !== ports.audioVersion()) return;
      const completed = await ports.speak(phrase, evidence.observation).catch(() => false);
      evidence.complete(completed);
      if (completed && ports.owns() && !ports.signal.aborted) ports.spoken?.(phrase);
    }));
  };
  for await (const event of events) {
    own();
    if (event.type === 'turn') {
      if (admitted) throw new Error('DUPLICATE_TURN');
      admitted = true; ports.playback.begin(event); ports.admitted?.(event); audioVersion = ports.audioVersion();
    }
    else if (event.type === 'text') {
      reply += event.delta;
      if (reply.length > 8000) throw new Error('TEXT_LIMIT');
      ports.playback.text(event.delta); ports.generated?.(event.delta); ports.reply(reply);
      phrases.push(event.delta).forEach(say);
    } else if (event.type === 'action' && !actions.has(event.id)) {
      if (ports.guidance) throw new Error('GUIDANCE_ONLY');
      if (actions.size >= 1) throw new Error('ACTION_LIMIT');
      actions.add(event.id); ports.action(event.id, event.target);
    } else if(event.type==='screen_hint'){
      if(!ports.guidance||!ports.hint)throw new Error('SCREEN_GUIDANCE_UNAVAILABLE');
      await ports.hint(event);own();
    } else if(event.type==='app_open'){
      if(!ports.guidance||!ports.openApp)throw new Error('APP_LAUNCH_UNAVAILABLE');
      await ports.openApp(event);own();
    } else if (event.type === 'error') throw new AssistantPublicFailure(event.message);
    else if (event.type === 'done') { done = true; ports.generationDone(); }
  }
  own(); if (!done) throw new Error('INCOMPLETE');
  phrases.finish().forEach(say); await Promise.all(audio); own();
  return { reply, actions: actions.size };
}
