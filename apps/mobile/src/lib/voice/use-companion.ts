import { COMPANION_GOAL_MAX,appOpenReceiptSchema,type AppOpenReceipt,type AvatarConfig,type ScreenHint } from '@mundoazul/shared';
import { CompanionScreen,SCREEN_RETRY,awaitScreenObservation,screenDetail,screenUnavailable,type ScreenLook } from './companion-screen';
import { prepareHeadAppearance } from '../../features/companion3d/head-appearance';
import { CompanionHeadSync } from './companion-head-sync';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { companionNative, presentCompanion, type CompanionControls } from '../../../modules/companion';
import type { CompanionPresentation,CompanionStatus } from '../../../modules/companion/types';
import { CompanionOwner, GUIDANCE_GOAL_TTL_MS, guidanceGoal, type GuidanceStart } from './companion-session';
import { waitForForeground } from './mic-permissions';
import { openAccountRoom } from './account-runtime';

interface Callbacks { listen(epoch: number): void;wake?(epoch:number):void; beginHeld(epoch: number): void; endHeld(): void; cancelHeld(): void; close(): void; requestMic(): Promise<boolean> }
const PORTRAIT_UNAVAILABLE = 'No pude preparar tu personaje. Vuelve a abrir MundoAzul para intentarlo otra vez.';

/** Explicit native lease; preferences, background events and restored JS never start it. */
export function useCompanion(account: string | null, enabled: boolean, callbacks: React.RefObject<Callbacks>, avatar: AvatarConfig,wakeEnabled=false) {
  const [owner] = useState(() => new CompanionOwner());
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [overlayAllowed, setOverlayAllowed] = useState(false);
  const [captureEpoch, setCaptureEpoch] = useState<number | null>(null);
  const readyNow = useRef(false);
  const [captureReady, setCaptureReady] = useState(false);
  const [nativeState,setNativeState]=useState<CompanionStatus|null>(null);
  const [observation]=useState(()=>new CompanionScreen());
  const portraitReady = Boolean(avatar);
  const [headSync] = useState(() => companionNative ? new CompanionHeadSync(companionNative) : null);
  const [message, setMessage] = useState('');
  const live = useRef({ account, enabled, avatar });
  live.current = { account, enabled, avatar };
  const current = useRef<string | null>(null);
  const lastPresentation = useRef('');
  /** Lo que pidió hacer en otra app: pendiente hasta que un inicio lo toma; activo mientras acompaña. */
  const pendingGoal = useRef<{ text: string; at: number } | null>(null);
  const [activeGoal, setActiveGoal] = useState<string | null>(null);
  /** Meta recién encendida: al salir de MundoAzul tu personaje da el primer paso, una sola vez por meta. */
  const [introGoal, setIntroGoal] = useState<string | null>(null);
  const flight = useRef<Promise<GuidanceStart> | null>(null);

  const stop = useCallback(() => {
    const id = current.current;
    current.current = null;
    lastPresentation.current = '';
    owner.stop();
    observation.clear();
    setSessionId(null);
    readyNow.current = false;
    setCaptureReady(false);
    setCaptureEpoch(null);
    setStarting(false);
    setActiveGoal(null);
    setIntroGoal(null);
    setNativeState(value=>value?{...value,hidden:false,wakeEnabled:false,wakeListening:false}:null);
    if (id) callbacks.current.close();
    if (id) void companionNative?.stop(id).catch(() => {});
  }, [owner, callbacks]);

  const headUnavailable = useCallback(() => {
    if (readyNow.current) {
      readyNow.current = false;
      callbacks.current.close();
    }
    setCaptureReady(false);
    setMessage(PORTRAIT_UNAVAILABLE);
  }, [callbacks]);

  const refresh = useCallback(async () => {
    const port = companionNative;
    if (!port) return;
    try {
      const status = await owner.readStatus(() => port.status());
      if (!status) return;
      setNativeState(status);
      setOverlayAllowed(status.overlayAllowed);
      if (status.active && status.sessionId && !owner.owns(status.sessionId, live.current.account)) {
        await port.stop(status.sessionId);
      } else if (current.current && (!status.active || !status.overlayAllowed)) stop();
      else if (status.sessionId && owner.owns(status.sessionId, live.current.account) && status.captureReady === false) {
        headUnavailable();
      }
    } catch { setMessage('No pude consultar el acompañamiento. Vuelve a abrir MundoAzul.'); }
  }, [owner, stop, headUnavailable]);

  useEffect(() => {
    const port = companionNative;
    if (!port) return;
    void refresh();
    const events = port.addListener('onCompanionEvent', (event) => {
      if (!event.sessionId || !owner.owns(event.sessionId, live.current.account)) return;
      setNativeState(event);
      if (Number.isSafeInteger(event.captureEpoch)) setCaptureEpoch(event.captureEpoch!);
      if (!event.active) {
        stop();
        setMessage(event.reason === 'screen_locked' ? 'El acompañamiento terminó al bloquear el celular.' : 'El acompañamiento terminó. Puedes iniciarlo otra vez desde aquí.');
        return;
      }
      if (event.action === 'pulse') {
        const id = event.sessionId;
        void port.renew(id).then(ok => { if (!ok && current.current === id) stop(); })
          .catch(() => { if (current.current === id) stop(); });
      }
      if (event.action === 'head_unavailable' || event.captureReady === false) headUnavailable();
      else if(event.action==='screen_invalidated')observation.clear(event.observationId);
      else if (event.action === 'listen') callbacks.current.listen(event.captureEpoch ?? -1);
      else if(event.action==='wake') (callbacks.current.wake??callbacks.current.listen)(event.captureEpoch??-1);
      else if(event.action==='hidden') callbacks.current.cancelHeld();
      else if (event.action === 'hold_start') callbacks.current.beginHeld(event.captureEpoch ?? -1);
      else if (event.action === 'hold_end') callbacks.current.endHeld();
      else if (event.action === 'hold_cancel') callbacks.current.cancelHeld();
    });
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    return () => { events.remove(); app.remove(); stop(); };
  }, [callbacks, owner, refresh, stop, headUnavailable]);

  useEffect(() => { pendingGoal.current = null; stop(); }, [account, enabled, stop]);
  useEffect(()=>{
    if(!sessionId||!companionNative?.configureWake)return;
    const id=sessionId;
    void companionNative.configureWake(id,wakeEnabled).then(state=>{
      if(owner.owns(id,live.current.account))setNativeState(state);
    }).catch(()=>{if(owner.owns(id,live.current.account))setMessage('El activador local no está disponible. Puedes tocar tu personaje para hablar.');});
  },[sessionId,wakeEnabled,owner]);

  useEffect(() => {
    if (!sessionId || !headSync || !captureReady) return;
    let cancelled = false;
    const currentOwner = () => !cancelled && readyNow.current && owner.owns(sessionId, live.current.account);
    void (async () => {
      try {
        const head = prepareHeadAppearance(avatar);
        const result = await headSync.replace(sessionId, head, currentOwner);
        if (!currentOwner()) return;
        if (result !== 'applied' && result !== 'stale') setMessage('No pude actualizar tu personaje aquí. El acompañamiento sigue disponible; vuelve a intentar el cambio desde MundoAzul.');
      } catch {
        if (currentOwner()) setMessage('No pude actualizar tu personaje aquí. Vuelve a intentar el cambio desde MundoAzul.');
      }
    })();
    return () => { cancelled = true; };
  }, [avatar, sessionId, captureReady, owner, headSync]);

  /** El mismo inicio para el botón y para un pedido de guía; resuelve qué pasó de verdad. */
  const begin = useCallback((): Promise<GuidanceStart> => {
    const identity = live.current.account;
    if (!companionNative?.start3d || !identity || !live.current.enabled) return Promise.resolve('unavailable');
    if (current.current) return flight.current ?? Promise.resolve('started');
    const id = owner.begin(identity);
    current.current = id;
    setStarting(true);
    setMessage('');
    const run = (async (): Promise<GuidanceStart> => {
      try {
        const state = await companionNative.status();
        if (!owner.owns(id, live.current.account)) return 'unavailable';
        setOverlayAllowed(state.overlayAllowed);
        if (!state.overlayAllowed) throw new Error('overlay');
        if (!(await callbacks.current.requestMic())) throw new Error('mic');
        if (!owner.owns(id, live.current.account)) return 'unavailable';
        if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
          const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
          if (!(await PermissionsAndroid.check(permission)) && await PermissionsAndroid.request(permission) !== 'granted') throw new Error('notification');
          await waitForForeground();
        }
        if (!owner.owns(id, live.current.account) || AppState.currentState !== 'active') throw new Error('foreground');
        const nextHead = prepareHeadAppearance(live.current.avatar);
        if (!companionNative.start3d) throw new Error('portrait');
        callbacks.current.close();
        const result = await companionNative.start3d(id, nextHead.revision, nextHead.base64);
        if (!owner.accept(id, live.current.account)) { await companionNative.stop(id); return 'unavailable'; }
        if (!result.active || result.sessionId !== id) throw new Error('native');
        setCaptureEpoch(result.captureEpoch ?? null);
        readyNow.current = result.captureReady === true;
        setCaptureReady(readyNow.current);
        setSessionId(id);
        const asked = pendingGoal.current && Date.now() - pendingGoal.current.at < GUIDANCE_GOAL_TTL_MS ? pendingGoal.current.text : null;
        pendingGoal.current = null;
        setActiveGoal(asked);
        setIntroGoal(asked);
        // La guía en la pantalla viene encendida en cada acompañamiento si Android la permite; la persona puede apagarla.
        setMessage(asked ? 'Tu personaje te acompaña. Sal de MundoAzul y te dirá por dónde empezar. Para detenerlo, arrástralo a la X o usa la notificación.'
          : 'Tu personaje te acompaña. Para detenerlo, arrástralo a la X o usa la notificación.');
        return 'started';
      } catch (error) {
        if (!owner.owns(id, live.current.account)) return 'unavailable';
        stop();
        const reason = error instanceof Error ? error.message : '';
        setMessage(reason === 'overlay' ? 'Permite mostrar tu personaje sobre otras apps y vuelve para iniciar.'
          : reason === 'mic' ? 'Permite el micrófono para iniciar el acompañamiento.'
          : reason === 'notification' ? 'Permite las notificaciones para tener siempre a mano Detener.'
          : reason === 'portrait' ? 'Tu personaje se está preparando. Intenta de nuevo en un momento.'
          : 'No pude iniciar. Vuelve a MundoAzul y toca Acompañarme otra vez.');
        return reason === 'overlay' || reason === 'mic' || reason === 'notification' ? 'setup' : 'unavailable';
      } finally { if (current.current === id) setStarting(false); }
    })();
    flight.current = run;
    void run.finally(() => { if (flight.current === run) flight.current = null; });
    return run;
  }, [callbacks, owner, stop]);
  const start = useCallback(() => { void begin(); }, [begin]);

  /**
   * Pedido de guía en otra app (el avatar o una actividad): enciende con lo que quiere hacer allí.
   * Si falta un permiso, abre Ayuda del personaje con ese paso (salvo openSetup: false); el pedido
   * sigue valiendo un rato para cuando toque Acompañarme. Ya acompañando, solo cambia lo que guía.
   */
  const startGuidance = useCallback(async (text: string, opts?: { openSetup?: boolean }): Promise<GuidanceStart> => {
    const asked = guidanceGoal(text, COMPANION_GOAL_MAX);
    if (!asked || !companionNative?.start3d || !live.current.account || !live.current.enabled) return 'unavailable';
    if (current.current && !flight.current) { pendingGoal.current = null; setActiveGoal(asked); setIntroGoal(asked); return 'started'; }
    pendingGoal.current = { text: asked, at: Date.now() };
    const result = await begin();
    if (result === 'setup' && opts?.openSetup !== false) openAccountRoom('ayuda');
    return result;
  }, [begin]);
  /** Olvida lo que guía (y un pedido pendiente); si ya acompaña, sigue encendido sin meta. */
  const clearGuidance = useCallback(() => { pendingGoal.current = null; setActiveGoal(null); setIntroGoal(null); }, []);
  /** El primer paso de esa meta ya se pidió: no se repite. */
  const takeIntro = useCallback((goal: string) => { setIntroGoal(value => value === goal ? null : value); }, []);

  const present = useCallback((value: CompanionPresentation) => {
    if (!current.current || sessionId !== current.current) return;
    const bounded = { ...value, caption: value.caption.slice(0, 240) };
    const key = JSON.stringify(bounded);
    if (lastPresentation.current === key) return;
    lastPresentation.current = key;
    void presentCompanion(sessionId, bounded)?.catch(stop);
  }, [sessionId, stop]);

  const openSettings = useCallback(() => {
    void companionNative?.openSettings().catch(() => setMessage('Abre Ajustes y permite mostrar MundoAzul sobre otras apps.'));
  }, []);
  const hide=useCallback(()=>{
    const id=current.current;if(id)void companionNative?.hide?.(id).catch(()=>setMessage('No pude ocultar el personaje. Puedes detenerlo desde la notificación.'));
  },[]);
  const openObservationSettings=useCallback(()=>{void companionNative?.openObservationSettings?.().catch(()=>setMessage('Abre Ajustes y busca Guía de MundoAzul en Accesibilidad.'));},[]);
  const openAssistantSettings=useCallback(()=>{void companionNative?.openAssistantSettings?.().catch(()=>setMessage('Abre Ajustes y elige tu aplicación de asistente digital.'));},[]);
  const setScreenEnabled=useCallback((value:boolean)=>{
    const id=current.current;if(!id)return;
    if(!value)observation.clear();
    void companionNative?.configureScreen?.(id,value).then(state=>{if(owner.owns(id,live.current.account))setNativeState(state);})
      .catch(()=>setMessage('No pude habilitar la guía de pantalla. Puedes seguir con la guía por voz.'));
  },[owner]);
  /**
   * Mira la pantalla para este turno: la imagen, o por qué no (sin la guía de Accesibilidad, apagada aquí,
   * esta app no deja, falló). Un fallo pasajero se intenta otra vez tras el segundo que pide Android.
   */
  const observe=useCallback(async(image=false):Promise<ScreenLook|null>=>{
    const id=current.current;observation.clear();
    if(!id||!companionNative?.observeScreen)return null;
    const source=image?companionNative.observeScreenImage:companionNative.observeScreen;
    if(!source)return null;
    const mine=()=>owner.owns(id,live.current.account)&&current.current===id;
    const started=Date.now();
    for(let attempt=0;;attempt++){
      const result=await awaitScreenObservation(()=>source.call(companionNative,id));
      if(!mine())return null;
      const seen=result?.available?observation.observe(result.observation):null;
      if(seen)return {observation:seen};
      const detail=result?result.available?'invalid':screenDetail(result.reason):'timeout';
      // Sin imagen (solo los botones de WhatsApp), lo único que vale decir es que falta activarla o la apagó.
      if(!image&&detail!=='screen_off'&&detail!=='accessibility_off')return null;
      if(attempt===0&&image&&SCREEN_RETRY.has(detail)&&Date.now()-started<1500){
        await new Promise(resolve=>setTimeout(resolve,1000));
        if(!mine())return null;
        continue;
      }
      return {unavailable:screenUnavailable(detail),detail};
    }
  },[owner]);
  const point=useCallback(async(hint:ScreenHint)=>{
    const id=current.current,seen=observation.match(hint);
    if(!id||!seen||!companionNative?.pointScreen)return false;
    const accepted=await companionNative.pointScreen(id,hint.observationId,hint.revision,hint.alias??null,hint.rect).catch(()=>false);
    return owner.owns(id,live.current.account)&&current.current===id&&observation.owns(seen)&&accepted;
  },[owner]);
  /** Abre la app que nombró la persona; el celular resuelve el nombre y responde qué pasó de verdad. */
  const openApp = useMemo(() => companionNative?.openApp ? async (name: string, store: boolean): Promise<AppOpenReceipt> => {
    const id = current.current, port = companionNative;
    if (!id || !port?.openApp) return { status: 'unavailable' };
    const raw = await port.openApp(id, name, store).catch(() => null);
    if (!owner.owns(id, live.current.account) || current.current !== id) return { status: 'unavailable' };
    observation.clear(); // Lo que se vio antes ya no sirve para señalar.
    const label = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 80) : '';
    const parsed = appOpenReceiptSchema.safeParse(raw && {
      status: raw.status,
      ...(label(raw.label) ? { label: label(raw.label) } : {}),
      ...(Array.isArray(raw.names) ? { names: raw.names.map(label).filter(Boolean).slice(0, 5) } : {}),
      ...(raw.visible !== undefined ? { visible: raw.visible } : {}),
    });
    return parsed.success ? parsed.data : { status: 'unavailable' };
  } : undefined, [owner, observation]);
  const ownedSessionId = sessionId && enabled && owner.owns(sessionId, account) ? sessionId : null;
  const controls = useMemo<CompanionControls>(() => ({
    supported: Boolean(companionNative?.start3d), active: Boolean(ownedSessionId), starting, overlayAllowed, portraitReady, message,
    start, stop, openSettings,hide,hidden:Boolean(ownedSessionId&&nativeState?.hidden),wakeSupported:nativeState?.wakeSupported===true,
    wakeEnabled:Boolean(ownedSessionId&&nativeState?.wakeEnabled),wakeListening:Boolean(ownedSessionId&&nativeState?.wakeListening),
    wakeReason:nativeState?.wakeReason??'off',
    screenAllowed:nativeState?.screenAllowed===true,screenEnabled:Boolean(ownedSessionId&&nativeState?.screenEnabled),assistantSelected:nativeState?.assistantSelected===true,
    screenIssue:ownedSessionId?nativeState?.screenIssue??null:null,
    openObservationSettings,setScreenEnabled,openAssistantSettings,
  }), [ownedSessionId, starting, overlayAllowed, portraitReady, message, start, stop, openSettings,hide,nativeState,openObservationSettings,setScreenEnabled,openAssistantSettings]);
  const guidance = useMemo(() => ({ available: Boolean(companionNative?.start3d) && enabled && Boolean(account), ready: overlayAllowed,
    goal: ownedSessionId ? activeGoal : null, start: startGuidance }), [enabled, account, overlayAllowed, ownedSessionId, activeGoal, startGuidance]);
  const screen = useMemo(() => ({ observe, point, ...(openApp ? { openApp } : {}) }), [observe, point, openApp]);
  return { controls, captureEpoch, active: Boolean(ownedSessionId), sessionId: captureReady ? ownedSessionId : null, captureReady: Boolean(ownedSessionId && captureReady), present,screen,
    startGuidance, clearGuidance, guidance, intro: ownedSessionId && captureReady ? introGoal : null, takeIntro };
}
