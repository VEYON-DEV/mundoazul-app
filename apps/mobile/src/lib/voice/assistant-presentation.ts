import type { AgentEvent, AppOpenEvent, AssistantTarget,ScreenHint } from '@mundoazul/shared';
import { AssistantHttpError, rejectedObservation } from './assistant-stream';
import { AssistantPublicFailure, consumeAssistantOutput } from './assistant-output';
import { ASSISTANT_HIDDEN, type AssistantState } from './assistant-state';
import type { AgentPlaybackLedger, AgentPlaybackNotice } from './agent-playback';
import type { ConversationLedger } from './conversation-ledger';
import type { Speaker } from './tts';

interface Ref<T> { current: T }
export interface AssistantPresentation {
  generation: Ref<number>;
  hide: Ref<ReturnType<typeof setTimeout> | null>;
  playback: AgentPlaybackLedger;
  ledger: ConversationLedger;
  speaker: Pick<Speaker, 'speak' | 'stop' | 'last' | 'cancellationVersion'>;
  guidance(): boolean;
  reader(): boolean;
  setState(value: AssistantState | ((previous: AssistantState) => AssistantState)): void;
  record(notice: AgentPlaybackNotice | null, interrupted?: boolean, turnId?: string | null): void;
  error(message: string, heard?: string): void;
  backgroundAnnounced(): void;
  navigate(target: AssistantTarget,actionId?:string): void;
  hint?(hint:ScreenHint):Promise<void>;
  openApp?(event:AppOpenEvent):Promise<void>;
  readyForReply?():void;
}
export interface PresentationIntent { text: string; generation: number; controller: AbortController;
  turn?: number; background?: boolean; attached?: AgentPlaybackNotice;ephemeral?:boolean;
  /** Lo inició la app, no la persona: si falla antes de decir algo, se cierra sin mensaje de error. */ quiet?:boolean }

/** Presentation and audio ownership are independent of React: a readiness probe owns neither until admitted. */
export async function presentAssistant(events: AsyncIterable<AgentEvent>, intent: PresentationIntent, ports: AssistantPresentation): Promise<boolean> {
  const { controller, text, turn, attached } = intent;
  const { playback, speaker, ledger, generation, hide, setState } = ports;
  const timeout = setTimeout(() => controller.abort(), 70000);
  let ownerId = intent.generation, announced = !intent.background;
  if (announced) setState({ ...ASSISTANT_HIDDEN, phase: 'thinking', heard: text });
  let reply = '', paint: ReturnType<typeof setTimeout> | null = null, lastPaint = 0;
  let spoken=false,speechFailed=false;
  const audioVersion=speaker.cancellationVersion;
  const renderReply = () => {
    paint = null;
    if (ownerId !== generation.current || controller.signal.aborted) return;
    lastPaint = Date.now(); setState({ ...ASSISTANT_HIDDEN, phase: 'answer', heard: text, reply });
  };
  try {
    const result = await consumeAssistantOutput(events, { signal: controller.signal, playback,
      guidance: ports.guidance(), owns: () => ownerId === generation.current, audioVersion: () => speaker.cancellationVersion,
      speak: async(phrase, observation) => {
        const completed=await speaker.speak(phrase,false,true,intent.ephemeral?{...observation,ephemeral:true}:observation);
        if(completed)spoken=true;else speechFailed=true;
        return completed;
      },
      reply: value => {
        if (!announced) throw new Error('unadmitted_background_output');
        reply = value;
        if (Date.now() - lastPaint >= 90) renderReply(); else paint ??= setTimeout(renderReply, 90);
      },
      action: (actionId, target) => { ports.navigate(target,actionId); if (turn !== undefined) ledger.action(turn, target); },
      generationDone: () => clearTimeout(timeout),
      ...(ports.hint?{hint:ports.hint}:{}),...(ports.openApp?{openApp:ports.openApp}:{}),
      admitted: metadata => {
        if (attached) playback.acknowledge(attached);
        if (intent.background && metadata.created) {
          announced = true; ownerId = ++generation.current; ports.backgroundAnnounced();
          if (hide.current) clearTimeout(hide.current);
          hide.current = null;
          setState({ ...ASSISTANT_HIDDEN, phase: 'thinking', heard: text });
        }
      },
      ...(turn === undefined||intent.ephemeral ? {} : { generated: (delta: string) => ledger.text(turn, delta), spoken: (phrase: string) => ledger.spoken(turn, phrase) }),
    });
    if (!result.reply) {
      if (turn !== undefined) ledger.finish(turn);
      if (announced) { ports.record(playback.settle(false)); setState(ASSISTANT_HIDDEN); }
      return true;
    }
    if (paint) clearTimeout(paint); renderReply();
    speaker.last = intent.ephemeral ? '' : reply; ports.record(playback.settle(false));
    if (turn !== undefined) ledger.finish(turn);
    setState(value => ({ ...value, finished: true }));
    if (!ports.reader()) hide.current = setTimeout(() => {
      if (ownerId === generation.current) setState(ASSISTANT_HIDDEN);
    }, 7000);
    if(!intent.background&&spoken&&!speechFailed&&result.actions===0&&speaker.cancellationVersion===audioVersion)ports.readyForReply?.();
    return true;
  } catch (failure) {
    if (attached && (failure instanceof AssistantPublicFailure
      || failure instanceof AssistantHttpError && rejectedObservation(failure.status))) playback.acknowledge(attached);
    if (ownerId !== generation.current) return false;
    controller.abort();
    if (!announced) return false;
    if (turn !== undefined) ledger.settle(); speaker.stop();
    const pending = playback.pendingTurn(); ports.record(playback.settle(true), true, pending);
    if ((intent.background || intent.quiet) && !reply) setState(ASSISTANT_HIDDEN);
    else ports.error(failure instanceof AssistantPublicFailure ? failure.message : 'No pude terminar de responder. Toca el micrófono y lo intentamos otra vez.', text);
    return false;
  } finally { clearTimeout(timeout); if (paint) clearTimeout(paint); if (intent.ephemeral && ownerId === generation.current) speaker.last = ''; }
}
