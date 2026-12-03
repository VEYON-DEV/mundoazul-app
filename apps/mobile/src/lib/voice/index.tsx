import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { useFocusEffect, useGlobalSearchParams, usePathname } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { useMe, useSession } from '../../api/queries';
import { useForeground } from '../use-foreground';
import { useInsideIsland } from '../donde';
import { Hablar } from '../../features/hablar/hablar.vista';
import { useHablarModelo } from '../../features/hablar/modelo';
import { TAB_NAMES } from '../../features/navegacion/destinos';
import { assistantScreen, CAMERA_ROUTE } from './navigation-destinations';
import { AssistantOverlay } from './AssistantOverlay';
import { ASSISTANT_HIDDEN } from './assistant-state';
import { useVoiceAccessibility } from './accessibility';
import { registerCommands, type VoiceCommand } from './commands';
import { TranscriptContext, type VoiceApi, VoiceContext } from './context';
import { useVoicePrefs } from './prefs';
import { Speaker } from './tts';
import { recognizer } from './stt';
import { useAssistantSession } from './use-assistant-session';
import { useVoiceInput } from './use-voice-input';
import { useTurnCamera } from './use-turn-camera';
import { useCompanion } from './use-companion';
import { useAppWake } from './use-app-wake';
import { walkSession } from '../../../modules/walk-session';
import { ConversationContinuation } from './conversation-continuation';
import { playWakeChime } from './wake-chime';
import { HOME_ROUTE,HomeConversationVoice } from './home-conversation';

export { useVoice, useVoiceTranscript, type VoiceApi } from './context';
export type { VoiceCommand } from './commands';
export type { MicPermission } from './stt';
export { setVoicePrefs, useVoicePrefs, type VoicePrefs, type VoiceSpeed } from './prefs';

/** Composición: captura, conversación y reproducción tienen ciclos independientes. */
export function VoiceProvider({ children }: { children: ReactNode }) {
  const prefs = useVoicePrefs();
  const auth = useSession();
  const me = useMe(Boolean(auth.data));
  const accountId = me.data ? auth.data?.user.id ?? null : null;
  useEffect(() => {
    if (auth.isSuccess) void walkSession?.reconcileOwner(auth.data?.user.id ?? '').catch(() => {});
  }, [auth.isSuccess, auth.data?.user.id]);
  const pathname = usePathname();
  const { page } = useGlobalSearchParams();
  const screen = assistantScreen(pathname, page, useInsideIsland());
  const redesignVoice = TAB_NAMES.some((tab) => pathname === `/${tab}`) || pathname.startsWith('/isla/');
  const [speaker] = useState(() => new Speaker());
  const [speaking, setSpeaking] = useState(false);
  const [continuation]=useState(()=>new ConversationContinuation());
  const conversationCallbacks=useRef<{replyFinished():boolean;localCommand():void}>({replyFinished:()=>false,localCommand:()=>{}});
  const appActive = useForeground();
  const accessibility = useVoiceAccessibility();
  const companionCallbacks = useRef({ listen(_epoch: number) {},wake(_epoch:number){}, beginHeld(_epoch: number) {}, endHeld() {}, cancelHeld() {}, close() {}, requestMic: async () => false });
  const companionAccount = accountId && auth.data?.session.id ? JSON.stringify([accountId, auth.data.session.id]) : null;
  const companion = useCompanion(companionAccount, prefs.enabled, companionCallbacks, me.data?.avatar ?? DEFAULT_AVATAR,prefs.wakeWord&&accessibility.ready&&!accessibility.screenReaderEnabled);
  const cameraMode = screen === CAMERA_ROUTE && appActive;
  const assistant = useAssistantSession(speaker, accountId, companion.active && !cameraMode ? 'companion:screen' : screen, accessibility.screenReaderEnabled, speaking, companion.controls.stop,companion.controls.hide,companion.screen,conversationCallbacks.current,companion.guidance,screen);
  const { camaraDisponible } = assistant;
  const { camaraActiva, registrarCamara, startCameraCapture } = useTurnCamera(cameraMode && camaraDisponible);
  const input = useVoiceInput({
    nickname: me.data?.profile.nickname ?? null,
    wakeAllowed: Boolean(accountId) && (appActive || companion.captureReady) && !speaking && assistant.state.phase === 'hidden' && accessibility.ready && !accessibility.screenReaderEnabled && prefs.enabled && prefs.wakeWord,
    companionSessionId: companion.sessionId,
    companionCaptureEpoch: companion.captureEpoch,
    nativeWakeSupported:companion.controls.wakeSupported,nativeWakeListening:companion.controls.wakeListening,
    onBegin: assistant.beginListening,
    onPartial: assistant.partial,
    onSpeechEnd: startCameraCapture,
    onAnswer: assistant.answer,
    onError: (message,heard)=>{continuation.stop();assistant.error(message,heard);},
    onSilence:()=>{continuation.stop();assistant.close();},
  });
  const live = useRef({ input, appActive, owner:companionAccount,pathname,enabled:prefs.enabled,companionActive: companion.active, interacting: assistant.state.phase !== 'hidden', reader: accessibility.screenReaderEnabled });
  live.current = { input, appActive, owner:companionAccount,pathname,enabled:prefs.enabled,companionActive: companion.active, interacting: assistant.state.phase !== 'hidden', reader: accessibility.screenReaderEnabled };
  /*
   * «hola», «oye» o «hey» dentro de la app (Android, Acompañarme apagado). En pausa mientras tu personaje habla,
   * escucha o piensa: su propia voz («Hola, Diego…») no lo llama. Los conteos de la rutina son cortos, así que
   * entre uno y otro «hola, descansar» sí llega. Un aviso o una respuesta ya dicha no lo apagan.
   */
  const appWakeOn = Platform.OS === 'android' && Boolean(accountId) && appActive && !companion.active && accessibility.ready
    && !accessibility.screenReaderEnabled && prefs.enabled && prefs.wakeWord && input.micPermission === 'granted';
  const appWakeIdle = !speaking && !input.listening && !input.preparing && !input.micHeld
    && assistant.state.phase !== 'listening' && assistant.state.phase !== 'thinking' && assistant.state.phase !== 'writing';
  const appWake = useAppWake(appWakeOn, appWakeIdle, (wake) => {
    if (!live.current.appActive || live.current.companionActive) return;
    playWakeChime();
    live.current.input.listen(false, undefined, wake);
  });
  // En Android, el «hola» lo escucha el lector de Acompañarme si está encendido, si no el de la app.
  const wakeSupported = Platform.OS === 'android' ? input.wakeSupported || appWake.supported : input.wakeSupported;
  const wakeListening = Platform.OS === 'android' ? (companion.active ? input.wakeListening : appWake.listening) : input.wakeListening;
  const homeConversation=useMemo(()=>new HomeConversationVoice({current:()=>live.current,
    prepare:assistant.preparePrompt,owns:assistant.owns,speak:text=>speaker.speak(text,true,false)},continuation),
  [assistant.preparePrompt,assistant.owns,speaker,continuation]);
  Object.assign(conversationCallbacks.current,{localCommand:()=>continuation.stop(),replyFinished:()=>homeConversation.replyFinished()});
  const listen = useCallback(() => { input.listen(true); }, [input.listen]);
  companionCallbacks.current = { listen: (epoch) => input.listen(true, epoch),wake:epoch=>{playWakeChime();input.listen(false,epoch);}, beginHeld: input.beginHeld, endHeld: input.endHeld,
    cancelHeld: () => { input.cancel(); assistant.close(); },
    close: () => { input.cancel(); assistant.close(); speaker.setBackgroundAllowed(false); }, requestMic: input.requestMic };

  useEffect(() => { speaker.setBackgroundAllowed(companion.captureReady); }, [speaker, companion.captureReady]);
  // Encendió Acompañarme para algo: al salir de MundoAzul tu personaje da el primer paso sin esperar que le hablen, una vez.
  // Espera un momento a que la otra app quede delante, y cede si la persona ya está hablando.
  const introGoal = companion.intro;
  const introIdle = (assistant.state.phase === 'hidden' || assistant.state.finished === true) && !speaking && !input.listening && !input.preparing;
  const { takeIntro } = companion, { introduce } = assistant;
  useEffect(() => {
    if (!introGoal || appActive || !introIdle) return;
    const timer = setTimeout(() => { takeIntro(introGoal); void introduce(introGoal); }, 1200);
    return () => clearTimeout(timer);
  }, [introGoal, appActive, introIdle, takeIntro, introduce]);
  useEffect(() => {
    companion.present({
      phase: input.listening||input.preparing ? 'listening' : assistant.state.phase === 'thinking' ? 'thinking' : speaking ? 'talking' : assistant.state.phase === 'error' ? 'error' : 'idle',
      caption: input.listening ? 'Te escucho…' : assistant.state.phase === 'thinking' ? 'Estoy pensando…' : assistant.state.reply || 'Tócame para pedir ayuda.',
      visible: !appActive,
    });
  }, [companion.present, appActive, input.listening,input.preparing, assistant.state.phase, assistant.state.reply, speaking]);

  useEffect(() => {
    speaker.onSpeaking = setSpeaking;
    return () => { speaker.onSpeaking = () => {}; speaker.stop(); };
  }, [speaker]);
  useEffect(() => {
    if (accessibility.ready) speaker.setScreenReaderEnabled(accessibility.screenReaderEnabled);
  }, [accessibility.ready, accessibility.screenReaderEnabled, speaker]);

  const close = useCallback(() => {
    continuation.stop();
    live.current.input.cancel();
    assistant.close();
  }, [assistant.close,continuation]);

  useEffect(() => {
    continuation.stop();
    live.current.input.cancel();
  }, [companionAccount,continuation]);
  useEffect(()=>{if(pathname!==HOME_ROUTE||!prefs.enabled||accessibility.screenReaderEnabled)continuation.stop();},[pathname,prefs.enabled,accessibility.screenReaderEnabled,continuation]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      if(!active)continuation.stop();
      if (active) void live.current.input.refresh();
      else if (!recognizer.requestingPermission && !live.current.companionActive) close();
    });
    return () => sub.remove();
  }, [close,continuation]);

  useEffect(() => {
    if (assistant.state.phase === 'hidden' || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => sub.remove();
  }, [assistant.state.phase, close]);

  const speak = useCallback((text: string, opts?: { interrupt?: boolean; explicit?: boolean }) => {
    if (!live.current.appActive) return Promise.resolve(false);
    // Las indicaciones automáticas esperan mientras la persona conversa.
    if (!opts?.explicit && live.current.interacting) return Promise.resolve(false);
    return speaker.speak(text, opts?.interrupt ?? true, opts?.explicit ?? false);
  }, [speaker]);

  const prompt = useCallback((text: string) => {
    if (!live.current.appActive) return;
    live.current.input.cancel();
    const token = assistant.preparePrompt(text);
    if (token < 0) return;
    void speaker.speak(text, true, false).then((completed) => {
      const L = live.current;
      if (completed && assistant.owns(token) && L.appActive && !L.reader && L.input.micPermission === 'granted') L.input.listen(false);
    });
  }, [assistant.preparePrompt, assistant.owns, speaker]);

  const greet=useCallback((text:string,beforeListen:()=>Promise<boolean>)=>homeConversation.greet(text,beforeListen),[homeConversation]);

  const write = useCallback(() => {
    close();
    assistant.setState({ ...ASSISTANT_HIDDEN, phase: 'writing' });
  }, [assistant.setState, close]);
  const ask = useCallback((text: string) => {
    input.cancel();
    assistant.beginListening();
    void assistant.answer([text], text.trim() ? startCameraCapture() : undefined);
  }, [input.cancel, assistant.beginListening, assistant.answer, startCameraCapture]);

  const value = useMemo<VoiceApi>(() => ({
    avatar: me.data?.avatar ?? null,
    headPhase: input.listening ? 'listening' : assistant.state.phase === 'thinking' ? 'thinking' : speaking ? 'talking' : assistant.state.phase === 'error' ? 'error' : 'idle',
    headPhrase: assistant.state.reply,
    headHoldStart: () => input.beginHeld(), headHoldEnd: () => input.endHeld(),
    companion: companion.controls, startGuidance: companion.startGuidance, clearGuidance: companion.clearGuidance,
    speak, prompt,greet, stop: close, speaking,
    thinking: assistant.state.phase === 'thinking', interacting: assistant.state.phase !== 'hidden',
    listen, listening: input.listening, preparing: input.preparing, micHeld: input.micHeld,
    cancelListening: close,
    screenReaderEnabled: accessibility.screenReaderEnabled, reduceMotion: accessibility.reduceMotion,
    enabled: prefs.enabled, canListen: input.canListen, wakeSupported,
    wakeListening, micPermission: input.micPermission, requestMic: input.requestMic, write,
    registrarCamara, camaraActiva, camaraDisponible,
  }), [speak, prompt,greet, close, speaking, assistant.state.phase, listen, input.listening, input.preparing, input.micHeld,
    me.data?.avatar, assistant.state.reply, input.beginHeld, input.endHeld, input.canListen, wakeSupported, wakeListening, input.micPermission, input.requestMic,
    accessibility.screenReaderEnabled, accessibility.reduceMotion, prefs.enabled, write, companion.controls, companion.startGuidance, companion.clearGuidance,
    registrarCamara, camaraActiva, camaraDisponible]);

  return (
    <VoiceContext.Provider value={value}>
      <TranscriptContext.Provider value={input.transcript}>
        <View style={styles.root}>
          {children}
          {redesignVoice && assistant.state.phase !== 'hidden' && assistant.state.phase !== 'writing'
            ? <RedesignVoice state={assistant.state} />
            : <AssistantOverlay state={assistant.state} avatar={me.data?.avatar ?? DEFAULT_AVATAR} onClose={close} onAsk={ask} />}
        </View>
      </TranscriptContext.Provider>
    </VoiceContext.Provider>
  );
}

function RedesignVoice({ state }: { state: ReturnType<typeof useAssistantSession>['state'] }) {
  return <Hablar {...useHablarModelo(state)} />;
}

export function useVoiceCommands(commands: VoiceCommand[], active = true): void {
  const ref = useRef(commands);
  useEffect(() => { ref.current = commands; });
  useFocusEffect(useCallback(() => active ? registerCommands(() => ref.current) : undefined, [active]));
}

const styles = StyleSheet.create({ root: { flex: 1 } });
