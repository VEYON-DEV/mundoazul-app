import { useCallback, useEffect, useRef, useState } from 'react';
import { uuid } from 'expo';
import { AppState,Platform } from 'react-native';
import { pcmCapture } from '../../../modules/voice-capture';
import { parseWake, wakeHints } from './commands';
import { GroqDictation } from './groq-dictation';
import { recognizer, type MicPermission } from './stt';
import { transcriptionTransport } from './transcription-source';
import { authorizedCapture } from './capture-authority';
import { finishVoiceInput } from './input-end';
import { playWakeChime } from './wake-chime';
import { capturePermission } from './mic-permissions';
import type { PendingTurnCamera } from './turn-camera';

interface Callbacks {
  nickname: string | null;
  wakeAllowed: boolean;
  companionSessionId?: string | null;
  companionCaptureEpoch?: number | null;
  nativeWakeSupported?:boolean;
  nativeWakeListening?:boolean;
  onBegin: () => unknown;
  onPartial: (text: string) => void;
  onSpeechEnd?: () => PendingTurnCamera | undefined;
  onAnswer: (alternatives: string[], camera?: PendingTurnCamera) => unknown;
  onError: (message: string, heard?: string) => void;
  onSilence: () => void;
}

/** Android uses the offline detector (Acompañarme's, or the in-app one while MundoAzul is in front). Only an activated turn reaches STT. */
export function useVoiceInput(callbacks: Callbacks) {
  const live = useRef(callbacks);
  live.current = callbacks;
  const requestedEpoch = useRef<number | null>(null);
  const requestedWake = useRef<number | null>(null);
  const [groq] = useState(() => new GroqDictation(authorizedCapture(pcmCapture, () => ({
    companionCaptureEpoch: requestedEpoch.current, appWake: requestedWake.current,
    foreground: AppState.currentState === 'active', companionSessionId: live.current.companionSessionId ?? null,
  })), transcriptionTransport, () => uuid.v4()));
  const [wakeSupported, setWakeSupported] = useState(recognizer.localAvailable);
  const [permission, setPermission] = useState<MicPermission>('undetermined');
  const [listening, setListening] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [micHeld, setMicHeld] = useState(false);
  const [wakeListening, setWakeListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [tick, setTick] = useState(0);
  const sequence = useRef(0);
  const mode = useRef<'idle' | 'wake' | 'opening' | 'request'>('idle');
  const delay = useRef(700);
  const finishRequested = useRef(false);

  const cancel = useCallback(() => {
    sequence.current += 1;
    requestedEpoch.current = null;
    requestedWake.current = null;
    mode.current = 'idle';
    recognizer.abort(true);
    groq.abort();
    groq.hold(false);
    setListening(false);
    setPreparing(false);
    setMicHeld(false);
    finishRequested.current = false;
    setWakeListening(false);
    setTranscript('');
    setTick((n) => n + 1);
  }, [groq]);

  const refresh = useCallback(async () => {
    setWakeSupported(recognizer.localAvailable);
    setPermission(await recognizer.permission(false));
  }, []);
  const requestMic = useCallback(async () => {
    const p = await recognizer.permission(true);
    setPermission(p);
    return p === 'granted';
  }, []);

  const finishListening = useCallback(() => {
    if (mode.current === 'opening') { finishRequested.current = true; return; }
    if (mode.current === 'request') void groq.stop();
  }, [groq]);
  /** [appWake]: el «hola» dentro de la app que abrió este turno (Android), para recibir lo dicho junto al llamado. */
  const listen = useCallback((manual = true, nativeEpoch?: number, appWake?: number) => {
    if (mode.current === 'opening') { finishRequested.current = true; return; }
    if (mode.current === 'request') { void groq.stop(); return; }
    cancel();
    requestedEpoch.current = nativeEpoch ?? live.current.companionCaptureEpoch ?? null;
    requestedWake.current = appWake ?? null;
    live.current.onBegin();
    const generation = sequence.current;
    mode.current = 'opening';
    setPreparing(true);
    let heard = '';
    let camera: PendingTurnCamera | undefined;
    const finish = (code: string|null) => {
      camera?.discard();
      camera = undefined;
      if (generation !== sequence.current) return;
      mode.current = 'idle';
      setListening(false);
      setPreparing(false);
      setMicHeld(false);
      setTranscript('');
      finishVoiceInput(code,manual,{
        silence:()=>live.current.onSilence(),
        error:error=>live.current.onError(sttMessage(error),heard),
      });
      setTick((n) => n + 1);
    };
    void (async () => {
      if (!groq.available) return finish('unavailable');
      if (AppState.currentState !== 'active' && !live.current.companionSessionId) return finish('foreground');
      // A background gesture cannot launch a permission dialog; the FGS already required permission.
      const actualPermission=await capturePermission(recognizer,manual,AppState.currentState==='active');
      setPermission(actualPermission);
      const permitted=actualPermission==='granted';
      if (!permitted) return finish('not-allowed');
      if (generation !== sequence.current) return;
      if (AppState.currentState !== 'active' && !live.current.companionSessionId) return finish('foreground');
      if (!await recognizer.release()) return finish('busy');
      if (generation !== sequence.current) return;
      mode.current = 'request';
      await groq.start({
        onSpeechEnd: () => { if (generation === sequence.current) camera = live.current.onSpeechEnd?.(); },
        onReady: () => {
          if (generation !== sequence.current) return;
          setPreparing(false); setListening(true);
          if (finishRequested.current) void groq.stop();
        },
        onPartial: (text) => {
          if (generation !== sequence.current) return;
          heard = text; setTranscript(text); live.current.onPartial(text);
        },
        onFinal: (alternatives) => {
          if (generation !== sequence.current) return;
          setListening(false);
          setPreparing(false); setMicHeld(false);
          const frame = camera;
          camera = undefined;
          void live.current.onAnswer(alternatives, frame);
        },
        onEnd: finish,
      }, manual);
    })();
  }, [cancel, groq]);

  // The native head already waited for its hold threshold; release must not wait a second time.
  const beginHeld = useCallback((nativeEpoch?: number) => {
    // Native hold_start creates a new intent and retires any previous tap capture.
    cancel();
    listen(true, nativeEpoch);
    groq.hold(true);
    setMicHeld(true);
  }, [listen, cancel, groq]);
  const endHeld = useCallback(() => { setMicHeld(false); groq.hold(false); finishListening(); }, [finishListening, groq]);

  useEffect(() => { void refresh(); return cancel; }, [cancel, refresh]);

  useEffect(() => {
    if(Platform.OS==='android')return;
    if (!callbacks.wakeAllowed || !groq.available || !wakeSupported || permission !== 'granted' || mode.current !== 'idle') return;
    const wait = setTimeout(() => {
      const generation = ++sequence.current;
      mode.current = 'wake';
      const began = Date.now();
      const activate = (text: string) => {
        if (generation === sequence.current && live.current.wakeAllowed && parseWake(text, live.current.nickname)) { playWakeChime(); listen(false); }
      };
      void (async () => {
        if (!await groq.release()) {
          if (generation !== sequence.current) return;
          mode.current = 'idle';
          delay.current = Math.min(delay.current * 2, 60_000);
          setTick((n) => n + 1);
          return;
        }
        await recognizer.prepare();
        if (generation !== sequence.current) return;
        recognizer.start({
          continuous: true, localOnly: true, hints: wakeHints(live.current.nickname),
          onReady: () => { if (generation === sequence.current) setWakeListening(true); },
          onPartial: activate,
          onFinal: (alternatives) => activate(alternatives[0] ?? ''),
          onEnd: (error) => {
            if (generation !== sequence.current) return;
            mode.current = 'idle'; setWakeListening(false);
            if (error === 'not-allowed' || error === 'service-not-allowed') setPermission('denied');
            if (error === 'on-device-unavailable' || error === 'language-not-supported') setWakeSupported(false);
            delay.current = Date.now() - began > 5000 ? 700 : Math.min(delay.current * 2, 60_000);
            setTick((n) => n + 1);
          },
        });
      })();
    }, delay.current);
    return () => clearTimeout(wait);
  }, [callbacks.wakeAllowed, permission, tick, wakeSupported, groq, listen]);

  useEffect(() => {
    if (!callbacks.wakeAllowed && mode.current === 'wake') cancel();
  }, [callbacks.wakeAllowed, cancel]);

  return { listen, cancel, refresh, requestMic, canListen: groq.available, wakeSupported:Platform.OS==='android'?callbacks.nativeWakeSupported===true:wakeSupported, listening, preparing, micHeld,
    beginHeld, endHeld, wakeListening:Platform.OS==='android'?callbacks.nativeWakeListening===true:wakeListening, transcript, micPermission: permission };
}

function sttMessage(code: string): string {
  if (code === 'not-allowed') return 'Permite el micrófono en Ajustes para que pueda escucharte.';
  if (code === 'foreground') return 'Vuelve a MundoAzul y toca el micrófono para hablarme.';
  if (code === 'busy') return 'Todavía no puedo abrir otro turno. Espera un momento y vuelve a tocar el micrófono.';
  if (code === 'unavailable') return 'Esta versión no tiene la captura de voz preparada. Actualiza MundoAzul para usar el micrófono.';
  if (code === 'capture-revoked' || code === 'capture-owner-required') return 'Se canceló la escucha. Toca tu personaje para empezar otra vez.';
  if (code === 'audio-capture') return 'No llega sonido del micrófono. Revisa que esté activado e intenta otra vez.';
  if (code === 'network') return 'No pude transcribir ahora. Revisa tu conexión y vuelve a tocar el micrófono.';
  return 'No alcancé a entenderte. Toca el micrófono y dime qué quieres hacer.';
}
