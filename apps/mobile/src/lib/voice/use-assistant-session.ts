import { CAMERA_SCREEN, type AgentEvent, type AgentTurnRequest,type AppOpenReceipt,type ScreenHint } from '@mundoazul/shared';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { legacyAssistantText, agentReceipt, type AgentTransport } from './assistant-stream';
import { AgentPlaybackLedger, type AgentPlaybackNotice } from './agent-playback';
import { ASSISTANT_HIDDEN, type AssistantState } from './assistant-state';
import { matchCommand, matchSafetyCommand, registeredCommands, type VoiceCommand } from './commands';
import { ConversationLedger } from './conversation-ledger';
import { declinesAction, navigationCommands } from './navigation';
import { navigateAssistantTarget, openAssistantCamera } from './navigation-runtime';
import { accountEntryCommands } from './account-commands';
import { openAccountRoom } from './account-runtime';
import { presentAssistant } from './assistant-presentation';
import { reenterAgent } from './agent-background';
import { agentConnection, requestAgent } from './agent-connection';
import { sendPlaybackNotice } from './agent-receipts';
import { useAgentBackground, canAnnounceBackground } from './use-agent-background';
import { useForeground } from '../use-foreground';
import type { Speaker } from './tts';
import { onPersonalConversationInvalidated } from '../personalization/privacy-fence';
import { notebookViewRequests } from '../personalization/use-notebook-view';
import { meKey, useSession } from '../../api/queries';
import { useQueryClient } from '@tanstack/react-query';
import { agentTurnFinished } from '../personalization/agent-turns';
import type { GuidanceStart } from './companion-session';
import { screenFields, type ScreenLook } from './companion-screen';
import { cameraTurnFields, type PendingTurnCamera } from './turn-camera';


interface ScreenGuide{observe(image?:boolean):Promise<ScreenLook|null>;point(hint:ScreenHint):Promise<boolean>;openApp?(name:string,store:boolean):Promise<AppOpenReceipt>}
interface ConversationCallbacks {replyFinished():boolean;localCommand():void}
/** Acompañarme a pedido: si este celular puede encenderlo, si ya tiene el permiso, qué guía ahora y cómo encenderlo. */
interface GuidancePort {available:boolean;ready:boolean;goal:string|null;start(goal:string):Promise<GuidanceStart>}
interface GuidanceRequest {goal:string;generation:number}
/** Lo que este celular puede hacer con lo que la API anunció; abrir apps solo acompañando. */
function baseCapabilities(owner: AgentTransport, guidance: boolean, canOpen: boolean): NonNullable<AgentTurnRequest['clientCapabilities']> {
  return {...(owner.notebookViews?{notebookViews:1 as const}:{}),...(owner.screenGuidance?{screenHints:1 as const}:{}),...(owner.therapy?{therapy:1 as const}:{}),
    ...(guidance&&canOpen&&owner.appLaunch===1?{appLaunch:1 as const}:{})};
}
export function useAssistantSession(speaker: Speaker, accountId: string | null, screen: string, reader: boolean, speaking: boolean, stopCompanion?: () => void,hideCompanion?:()=>void,screenGuide?:ScreenGuide,conversation?:ConversationCallbacks,guide?:GuidancePort,route=screen) {
  const auth=useSession(),sessionId=auth.data?.user.id===accountId?auth.data?.session.id:null,queryClient=useQueryClient();
  const [state, setState] = useState<AssistantState>(ASSISTANT_HIDDEN);
  const [ledger] = useState(() => new ConversationLedger());
  const connection = useRef<AgentTransport | null>(null);
  const [playback] = useState(() => new AgentPlaybackLedger(turnId => {
    const owner = connection.current;
    if (owner) void agentReceipt(`turns/${turnId}/started`, {}, owner);
  }));
  const generation = useRef(0);
  const current = useRef<AbortController | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef({ accountId,sessionId, screen, route, reader, stopCompanion,hideCompanion,screenGuide,conversation,guide });
  live.current = { accountId,sessionId, screen, route, reader, stopCompanion,hideCompanion,screenGuide,conversation,guide };
  const [cameraSession, setCameraSession] = useState<string | null>(null);
  const camaraDisponible = Boolean(sessionId && cameraSession === sessionId);
  const connectionCheck = useRef(0);
  const connect = useCallback(async (session: typeof sessionId) => {
    const check = ++connectionCheck.current;
    const owner = await agentConnection(session ?? undefined);
    if (session && live.current.sessionId === session && check === connectionCheck.current) {
      setCameraSession(owner.camera === 1 ? session : null);
    }
    return owner;
  }, []);
  useEffect(() => {
    if (sessionId) void connect(sessionId).catch(() => {});
    return () => { connectionCheck.current++; };
  }, [connect, sessionId]);
  /** El avatar pidió encender Acompañarme en esta respuesta: se enciende al terminar de decirla. */
  const guidanceRequest = useRef<GuidanceRequest | null>(null);
  const record = useCallback((notice: AgentPlaybackNotice | null, interrupted = false, turnId?: string | null) => {
    const owner = connection.current;
    if (!owner) return;
    if (notice) void sendPlaybackNotice(notice, owner).then(accepted => { if (accepted !== 'unknown') playback.acknowledge(notice); });
    else if (interrupted && turnId) void agentReceipt(`turns/${turnId}/interrupt`, {}, owner);
  }, [playback]);
  const backgroundOwner = useRef<AbortController | null>(null);
  const backgroundAnnounced = useRef(false);

  const cancel = useCallback((interrupted = false) => {
    generation.current += 1;
    if (hide.current) clearTimeout(hide.current);
    hide.current = null;
    const pending = playback.pendingTurn();
    speaker.stop();
    record(playback.settle(true), true, pending);
    if (interrupted) ledger.interrupt(backgroundOwner.current !== current.current && (current.current || speaker.isSpeaking) ? speaker.last : '');
    else ledger.settle();
    current.current?.abort();
    current.current = null; backgroundOwner.current = null;
    return generation.current;
  }, [ledger, playback, record, speaker]);

  const close = useCallback(() => {
    cancel();
    setState(ASSISTANT_HIDDEN);
  }, [cancel]);
  useEffect(()=>onPersonalConversationInvalidated(userId=>{
    if(userId!==live.current.accountId)return;
    generation.current+=1;if(hide.current)clearTimeout(hide.current);hide.current=null;
    current.current?.abort();current.current=null;backgroundOwner.current=null;
    speaker.stop();speaker.forget();ledger.clear();playback.clear();connection.current=null;setState(ASSISTANT_HIDDEN);
  }),[ledger,playback,speaker]);

  useEffect(() => {
    close();
    ledger.clear();
    playback.clear(); connection.current = null;
    speaker.forget();
    notebookViewRequests.setIdentity(accountId&&sessionId?{userId:accountId,sessionId}:null);
    return () => { cancel(); ledger.clear(); playback.clear(); connection.current = null; };
  }, [accountId,sessionId, screen.startsWith('companion:'), cancel, close, ledger, playback]);

  const beginListening = useCallback(() => {
    const id = cancel(true);
    setState({ ...ASSISTANT_HIDDEN, phase: 'listening' });
    return id;
  }, [cancel]);

  const partial = useCallback((text: string) => {
    setState((s) => s.phase === 'listening' ? { ...s, heard: text } : s);
  }, []);

  const error = useCallback((message: string, heard = '') => {
    setState({ ...ASSISTANT_HIDDEN, phase: 'error', reply: message, heard });
  }, []);

  const attemptBackground = useRef<() => void>(() => {});
  const foreground = useForeground();
  const backgroundAllowed = canAnnounceBackground(foreground, screen.startsWith('companion:') ? screen : route);
  const present = useCallback((events: AsyncIterable<AgentEvent>, text: string, id: number,
    controller: AbortController, turn?: number, background = false, attached?: AgentPlaybackNotice,ephemeral=false,readyForReply?:()=>void,quiet=false) =>
    presentAssistant(events, { text, generation: id, controller, turn, background, attached,ephemeral,quiet }, {
      generation, hide, playback, ledger, speaker, setState, record, error,navigate:(target,actionId)=>{
        if(live.current.accountId!==accountId||live.current.sessionId!==sessionId)return;
        if(target.kind==='companion'){guidanceRequest.current={goal:target.goal,generation:id};return;}
        if(target.kind==='notebook'&&actionId&&accountId&&sessionId){
          notebookViewRequests.setIdentity({userId:accountId,sessionId});notebookViewRequests.receive(actionId,target);
        }
        navigateAssistantTarget(target, live.current.route);
      },
      hint:async hint=>{
        const owner=connection.current;
        if(!owner||owner.screenGuidance!==1||!live.current.screenGuide||live.current.accountId!==accountId||live.current.sessionId!==sessionId)return;
        const accepted=await live.current.screenGuide.point(hint);
        if(controller.signal.aborted||id!==generation.current||owner!==connection.current||live.current.accountId!==accountId||live.current.sessionId!==sessionId)return;
        await agentReceipt(`screen-hints/${hint.id}/receipt`,{observationId:hint.observationId,revision:hint.revision,accepted},owner);
      },
      openApp:async event=>{
        const owner=connection.current,guide=live.current.screenGuide;
        if(!owner||owner.appLaunch!==1||!guide?.openApp||live.current.accountId!==accountId||live.current.sessionId!==sessionId)return;
        const receipt=await guide.openApp(event.app,event.store);
        if(controller.signal.aborted||id!==generation.current||owner!==connection.current||live.current.accountId!==accountId||live.current.sessionId!==sessionId)return;
        await agentReceipt(`app-opens/${event.id}/receipt`,receipt,owner);
      },
      guidance: () => live.current.screen.startsWith('companion:'), reader: () => live.current.reader,readyForReply,
      backgroundAnnounced: () => { backgroundAnnounced.current = true; },
    }), [accountId,sessionId,error, ledger, playback, record, speaker]);

  const runBackground = useCallback(async () => {
    if (current.current || speaker.isSpeaking) return false;
    const id = generation.current, controller = new AbortController();
    current.current = controller; backgroundOwner.current = controller; backgroundAnnounced.current = false;
    const at={user:live.current.accountId,session:live.current.sessionId};
    try {
      const owner = await connect(at.session);
      if (id !== generation.current || controller.signal.aborted||live.current.accountId!==at.user||live.current.sessionId!==at.session) return false;
      connection.current = owner;
      return await present(reenterAgent(owner, controller.signal), '', id, controller, undefined, true);
    } catch { return false; }
    finally {
      if (current.current === controller) current.current = null;
      if (backgroundOwner.current === controller) backgroundOwner.current = null;
    }
  }, [connect, present, speaker]);
  attemptBackground.current = useAgentBackground({ accountId, foreground, allowed: backgroundAllowed,
    busy: speaking || !(state.phase === 'hidden' || state.finished), run: runBackground });
  useEffect(() => {
    if (!backgroundAllowed && backgroundOwner.current !== null && backgroundOwner.current === current.current) {
      if (backgroundAnnounced.current) close();
      else { backgroundOwner.current.abort(); current.current = null; backgroundOwner.current = null; }
    }
  }, [backgroundAllowed, close]);

  const answer = useCallback(async (alternatives: string[], camera?: PendingTurnCamera) => {
    const text = alternatives[0]?.trim().slice(0, 500) ?? '';
    if (!text) { camera?.discard(); return; }
    const id = generation.current;
    const screen = live.current.screen;
    const input = ledger.request(text, screen);
    const turn = ledger.begin(input.text);
    const guidance = screen.startsWith('companion:');
    const globals: VoiceCommand[] = [
      ...(guidance ? [{ phrases: ['deja de acompañarme', 'termina el acompañamiento', 'cierra el acompañamiento','deja de escuchar','detente'], label: 'Terminar acompañamiento', run: () => live.current.stopCompanion?.() },
        {phrases:['ocultate','oculta el personaje','escondete un rato'],label:'Ocultar personaje',run:()=>live.current.hideCompanion?.()}] : []),
      { phrases: ['silencio', 'basta', 'detente', 'deja de hablar'], label: 'Silencio', run: () => speaker.stop() },
      { phrases: ['repite', 'otra vez', 'que dijiste', 'no te escuche'], label: 'Repetir', run: () => { void speaker.speak(speaker.last, true, true); } },
      { phrases: ['ayuda', 'que puedo decir', 'ayudame'], label: 'Ayuda', run: () => { void speaker.speak(guidance ? 'Puedo orientarte paso a paso en WhatsApp. Dime qué quieres hacer y qué ves en la pantalla.' : 'Puedes decir: quiero hacer ejercicio, ir al Valle del Movimiento, ver mi progreso o salir. ¿Qué hacemos?', true, true); } },
    ];
    const route = live.current.route;
    const navigation = [...accountEntryCommands(openAccountRoom, route), ...navigationCommands((target) => {
      navigateAssistantTarget(target, route);
      ledger.action(turn, target);
    }, route, camaraDisponible ? openAssistantCamera : undefined)];
    // Una negativa como «no quiero sentado» necesita interpretación, no coincidencia por palabra.
    const registered = guidance ? [] : registeredCommands();
    const command = matchSafetyCommand(text, registered)
      ?? (declinesAction(text) ? null : matchCommand(alternatives, [...registered, ...(guidance ? [] : navigation), ...globals]));
    if (command) {
      camera?.discard();
      live.current.conversation?.localCommand();
      setState(ASSISTANT_HIDDEN);
      try {
        command.run();
        ledger.text(turn, `Acción local solicitada: ${command.label}.`);
        ledger.finish(turn);
      } catch { error('No pude abrir ese destino. Podemos intentar con otra isla.'); }
      return;
    }
    if (!live.current.accountId) {
      camera?.discard();
      ledger.finish(turn);
      error('Primero crea tu personaje para que conversemos.', text);
      return;
    }
    const controller = new AbortController();
    if (camera) controller.signal.addEventListener('abort', camera.discard, { once: true });
    current.current = controller;
    const at={user:live.current.accountId,session:live.current.sessionId};
    let followUp=false;
    guidanceRequest.current=null;
    try {
      const owner = await connect(at.session);
      if (id !== generation.current || controller.signal.aborted||live.current.accountId!==at.user||live.current.sessionId!==at.session) return;
      connection.current = owner;
      const attached = playback.pendingForNextTurn();
      const look=guidance&&owner.screenGuidance===1?await live.current.screenGuide?.observe(owner.screenVision===1).catch(()=>null):null;
      const cameraFrame = screen === CAMERA_SCREEN && owner.camera === 1 ? await camera?.take() : undefined;
      if(id!==generation.current||controller.signal.aborted||live.current.accountId!==at.user||live.current.sessionId!==at.session)return;
      const screenNow=screenFields(look,owner);
      // Solo una API que lo anunció recibe estos campos: una anterior rechazaría el pedido.
      const port=owner.companionStart===1?live.current.guide:undefined;
      const offerStart=!guidance&&port?.available===true,companionGoal=guidance?port?.goal:null;
      const capabilities:NonNullable<AgentTurnRequest['clientCapabilities']>={...baseCapabilities(owner,guidance,Boolean(live.current.screenGuide?.openApp)),
        ...(offerStart?{companionStart:1 as const,...(port.ready?{companionReady:1 as const}:{})}:{})};
      const durable: AgentTurnRequest = { clientTurnId: randomUUID(), text: legacyAssistantText(input),
        surface: guidance ? 'companion' : 'app',
        ...cameraTurnFields(screen, capabilities, cameraFrame),
        ...screenNow,...(companionGoal?{companionGoal}:{}),
        ...(attached ? { interruptedTurnId: attached.turnId, playback: attached.playback } : {}) };
      await present(requestAgent(input, durable, owner, controller.signal), text, id, controller, turn, false, attached,Boolean(screenNow.observation),()=>{followUp=true;});
      // Encender Acompañarme espera a que termine la respuesta: sus permisos y su inicio cerrarían la voz.
      // La acción llega por un callback del stream: el valor de la referencia cambió durante el await.
      const asked=guidanceRequest.current as GuidanceRequest|null;guidanceRequest.current=null;
      if(asked&&asked.generation===id&&id===generation.current&&!controller.signal.aborted&&live.current.accountId===at.user&&live.current.sessionId===at.session)
        void live.current.guide?.start(asked.goal);
      if(live.current.accountId===at.user){agentTurnFinished();void queryClient.invalidateQueries({queryKey:meKey});}
    } catch {
      if (id === generation.current) error('No pude conectar con tu compañero.', text);
    } finally {
      camera?.discard();
      if (camera) controller.signal.removeEventListener('abort', camera.discard);
      if (current.current === controller) current.current = null;
      const continued=followUp&&id===generation.current&&!controller.signal.aborted&&live.current.accountId===at.user&&live.current.sessionId===at.session
        &&live.current.conversation?.replyFinished();
      if(!continued)attemptBackground.current();
    }
  }, [camaraDisponible, connect, error, ledger, playback, present, speaker, queryClient]);

  /**
   * Encendió Acompañarme para una meta y salió de MundoAzul: un solo turno que inicia la app, no la persona.
   * El servidor lo guarda como contexto de la app; tu personaje mira la pantalla (si puede) y da el primer paso.
   * Si falla, calla: nadie le preguntó nada.
   */
  const introduce = useCallback(async (goal: string) => {
    if (current.current || speaker.isSpeaking || !live.current.accountId || !live.current.screen.startsWith('companion:')) return false;
    // Como un turno nuevo: la tarjeta anterior ya terminó y su temporizador no debe cerrar este.
    const id = cancel(), controller = new AbortController();
    current.current = controller;
    const at={user:live.current.accountId,session:live.current.sessionId};
    const stale=()=>id!==generation.current||controller.signal.aborted||live.current.accountId!==at.user||live.current.sessionId!==at.session;
    try {
      const owner = await connect(at.session);
      if (stale() || owner.companionIntro !== 1) return false;
      connection.current = owner;
      const look=owner.screenGuidance===1?await live.current.screenGuide?.observe(owner.screenVision===1).catch(()=>null):null;
      if (stale()) return false;
      const screenNow=screenFields(look,owner);
      const request: AgentTurnRequest = { clientTurnId: randomUUID(), text: '', trigger: 'companion_start', surface: 'companion',
        screen: live.current.screen, companionGoal: goal, ...screenNow, clientCapabilities: baseCapabilities(owner, true, Boolean(live.current.screenGuide?.openApp)) };
      return await present(requestAgent({ text: '', history: [], screen: live.current.screen }, request, owner, controller.signal),
        '', id, controller, undefined, false, undefined, Boolean(screenNow.observation), undefined, true);
    } catch { return false; }
    finally { if (current.current === controller) current.current = null; }
  }, [cancel, connect, present, speaker]);

  const preparePrompt = useCallback((text: string) => {
    if (backgroundOwner.current !== null && backgroundOwner.current === current.current) return -1;
    const token = cancel();
    ledger.note(text);
    setState(ASSISTANT_HIDDEN);
    return token;
  }, [cancel, ledger]);

  const owns = useCallback((token: number) => token === generation.current, []);
  return { state, setState, close, cancel, beginListening, partial, answer, error, preparePrompt, owns, introduce, camaraDisponible };
}
