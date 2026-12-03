import { type Dispatch, type RefObject, useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion, success, tap } from '../../../lib/feedback';
import type { VoiceApi } from '../../../lib/voice/context';
import type { ActivityProps } from '../types';
import type { Frame } from './pose';
import { counted } from './routine-model';
import { CHAIR_LIMIT, HOLD } from './sppb';
import { runChairCount } from './therapy-countdown';
import { type FlowAction, MIN_WALK, type Step } from './therapy-flow';
import { type BalanceState, BalanceWatch, type ChairState, ChairWatch, seatedForChair } from './therapy-sensing';
import { SAY } from './therapy-speech';

export type Mode = 'mira' | 'cuenta' | 'midiendo' | 'hecho';

const NO_SHOW_MS = 6000;
const SHOW_MS = 1400;
const REPS = 5;
/** Dos marcas demasiado juntas son un doble toque del acompañante. */
const MIN_REP = 0.6;

interface Options {
  step: Step;
  stepKey: string;
  tries: number;
  camera: boolean;
  focused: boolean;
  paused: boolean;
  pausedNow: RefObject<boolean>;
  voice: Pick<VoiceApi, 'speaking' | 'interacting' | 'stop'>;
  say: ActivityProps['say'];
  dispatch: Dispatch<FlowAction>;
  onInterrupted: (note: string) => void;
}

export function useTherapyMeasurement({ step: s, stepKey, tries, camera, focused, paused, pausedNow, voice, say, dispatch, onInterrupted }: Options) {
  const [mode, setMode] = useState<Mode>('mira');
  const activeNow = useRef(focused);
  activeNow.current = focused;
  /** Cuándo empezó lo que se mide (ms de Date.now): el toque de «Iniciar» o el «¡Ya!» de la silla. */
  const [since, setSince] = useState<number | null>(null);
  /** Esta prueba la marca quien acompaña (sin cámara, o la cámara dejó de verte). */
  const [byHand, setByHand] = useState(true);
  const [balance, setBalance] = useState<BalanceState | null>(null);
  const [chair, setChair] = useState<ChairState | null>(null);
  /** Veces que se paró, marcadas a mano. */
  const [taps, setTaps] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [result, setResult] = useState<{ seconds: number | null; measured: boolean } | null>(null);
  const [slow, setSlow] = useState(false);
  const [chairCueReady, setChairCueReady] = useState(false);
  const watch = useRef<{ balance: BalanceWatch | null; chair: ChairWatch | null; once: ChairWatch | null }>({ balance: null, chair: null, once: null });
  /** Ya terminó lo que se medía: los cuadros que llegan antes del próximo render no lo terminan otra vez. */
  const ended = useRef(false);
  const lastTap = useRef(0);
  const startingChair = useRef(false);
  const chairAutomatic = useRef(false);
  const handReps = useRef(0);

  const reset = useCallback((withCamera: boolean) => {
    setMode('mira');
    setSince(null);
    setByHand(!withCamera);
    setBalance(null);
    setChair(null);
    setTaps(0);
    setCount(null);
    setResult(null);
    setSlow(false);
    setChairCueReady(false);
    startingChair.current = false;
    chairAutomatic.current = false;
    handReps.current = 0;
    watch.current = { balance: null, chair: null, once: null };
    ended.current = false;
    lastTap.current = 0;
  }, []);
  // Cada paso empieza limpio: sin medición a medias.
  useLayoutEffect(() => reset(camera), [stepKey]);

  /** Un número nunca corta una frase ni se acumula detrás de otro. */
  const cue = (text: string) => {
    if (!voice.speaking && !voice.interacting) void say(text);
  };

  /** Pasa a mano: lo que contó la cámara sigue desde donde iba. */
  const toHand = (stands?: number) => {
    setByHand(true);
    setSlow(false);
    if (stands !== undefined) { handReps.current = stands; setTaps(stands); }
    if (s.kind === 'equilibrio' && mode === 'midiendo') {
      const b = watch.current.balance?.current;
      setSince(b?.kind === 'contando' ? b.start : Date.now());
    }
    watch.current = { balance: null, chair: null, once: null };
  };
  const show = (seconds: number | null, measured: boolean) => {
    ended.current = true;
    setResult({ seconds, measured });
    setMode('hecho');
  };
  // El resultado se ve un momento y sigue solo.
  useEffect(() => {
    if (mode !== 'hecho' || !result || !focused || paused) return;
    const id = setTimeout(
      () => {
        if (!activeNow.current || pausedNow.current) return;
        if (s.kind === 'equilibrio') dispatch({ type: 'postura', seconds: result.seconds ?? 0, measured: result.measured });
        else if (s.kind === 'silla') dispatch({ type: 'silla', seconds: result.seconds, measured: result.measured });
      },
      prefersReducedMotion() ? 500 : SHOW_MS,
    );
    return () => clearTimeout(id);
  }, [mode, result, focused, paused, stepKey]);

  // Equilibrio: «Iniciar» corre los 10 s; con cámara, empieza a contar cuando te ve quieto.
  const startBalance = () => {
    if (s.kind !== 'equilibrio' || mode !== 'mira' || pausedNow.current || !focused) return;
    voice.stop();
    ended.current = false;
    watch.current.balance = null;
    setBalance(null);
    setSince(Date.now());
    setMode('midiendo');
  };
  const endPose = (seconds: number, measured: boolean) => {
    if (s.kind !== 'equilibrio' || ended.current || pausedNow.current || !focused) return;
    const held = Math.max(0, Math.min(HOLD, seconds));
    if (held >= HOLD) {
      success();
      cue(SAY.aguanto);
    } else tap();
    show(held, measured);
  };
  /** «Se movió»: lo que alcanzó a aguantar. */
  const moved = () => {
    if (s.kind !== 'equilibrio' || mode !== 'midiendo' || since === null || pausedNow.current || !focused) return;
    const b = watch.current.balance?.current;
    const from = !byHand && b?.kind === 'contando' ? b.start : since;
    const seconds = (Date.now() - from) / 1000;
    // Un doble toque en «Iniciar» no cuenta como haberse movido.
    if (seconds < 0.4) return;
    endPose(seconds, false);
  };
  // A mano: a los 10 s aguantó.
  useEffect(() => {
    if (s.kind !== 'equilibrio' || mode !== 'midiendo' || !byHand || since === null || paused || !focused) return;
    const id = setTimeout(() => endPose(HOLD, false), Math.max(0, since + HOLD * 1000 - Date.now()));
    return () => clearTimeout(id);
  }, [mode, byHand, since, paused, stepKey, focused]);
  // Con cámara: si no empieza a contar en un rato, ofrece contarlo a mano (sin cortar nada).
  useEffect(() => {
    setSlow(false);
    if (byHand || paused || !focused || mode !== 'midiendo' || s.kind !== 'equilibrio' || balance?.kind === 'contando') return;
    const id = setTimeout(() => setSlow(true), NO_SHOW_MS);
    return () => clearTimeout(id);
  }, [byHand, mode, stepKey, balance?.kind, paused, focused]);

  // Caminar: lo cronometra quien acompaña.
  const startWalk = () => {
    if (s.kind !== 'marcha' || mode !== 'mira' || pausedNow.current || !focused) return;
    voice.stop();
    ended.current = false;
    setSince(Date.now());
    setMode('midiendo');
  };
  const arrived = () => {
    if (s.kind !== 'marcha' || mode !== 'midiendo' || since === null || ended.current || pausedNow.current || !focused) return;
    const seconds = (Date.now() - since) / 1000;
    if (seconds < MIN_WALK) return;
    ended.current = true;
    success();
    setSince(null);
    setMode('mira');
    dispatch({ type: 'intento', seconds });
  };

  // Silla, una vez: puede confirmarlo quien acompaña o detectarlo la cámara.
  const answerOnce = (ok: boolean) => {
    if (s.kind !== 'silla-una' || ended.current || pausedNow.current || !focused) return;
    ended.current = true;
    voice.stop();
    if (ok) success();
    dispatch({ type: 'silla-una', ok });
  };

  // Manual: el acompañante ve el comienzo. Automático: la voz da la salida al acabar «Uno».
  const startChair = (automatic = false) => {
    if (s.kind !== 'silla' || mode !== 'mira' || startingChair.current || pausedNow.current || !focused) return;
    startingChair.current = true;
    chairAutomatic.current = automatic;
    voice.stop();
    ended.current = false;
    setTaps(0);
    handReps.current = 0;
    setChair(null);
    setCount(3);
    setMode('cuenta');
  };
  const beginChairTiming = useEffectEvent(() => {
    if (pausedNow.current || !focused || s.kind !== 'silla' || mode !== 'cuenta') return;
    const go = Date.now();
    lastTap.current = 0;
    watch.current.chair = byHand ? null : new ChairWatch(go, REPS);
    setSince(go);
    setCount(0);
    setMode('midiendo');
  });
  const readCount = useEffectEvent((n: number) => say(counted(n)));
  const countInterrupted = useEffectEvent(() => {
    if (pausedNow.current || !focused) return;
    reset(camera && !byHand);
    onInterrupted('La cuenta se interrumpió. Descansa antes de volver a empezar.');
  });
  useEffect(() => {
    if (s.kind !== 'silla' || mode !== 'cuenta' || count === null || paused || !focused || pausedNow.current) return;
    const next = () => { if (count === 1) beginChairTiming(); else setCount(count - 1); };
    if (chairAutomatic.current) return runChairCount(readCount(count), count === 1 ? 0 : 1000, next, countInterrupted);
    cue(counted(count));
    const id = setTimeout(next, 1000);
    return () => clearTimeout(id);
  }, [mode, count, paused, focused, stepKey]);
  const endChair = (seconds: number | null, measured: boolean) => {
    if (s.kind !== 'silla' || ended.current || pausedNow.current || !focused) return;
    if (seconds !== null && seconds <= CHAIR_LIMIT) {
      success();
      cue(SAY.sillaLista);
    }
    show(seconds, measured && seconds !== null);
  };
  // Pasado el minuto, la silla termina sola (vale 0, como en la hoja).
  useEffect(() => {
    if (s.kind !== 'silla' || mode !== 'midiendo' || since === null || paused || !focused) return;
    const id = setTimeout(() => endChair((Date.now() - since) / 1000, !byHand), Math.max(0, since + CHAIR_LIMIT * 1000 + 100 - Date.now()));
    return () => clearTimeout(id);
  }, [mode, since, byHand, paused, focused, stepKey]);
  const stoodUp = () => {
    if (s.kind !== 'silla' || mode !== 'midiendo' || since === null || !byHand || ended.current || pausedNow.current || !focused) return;
    const now = (Date.now() - since) / 1000;
    if (now - lastTap.current < MIN_REP) return;
    lastTap.current = now;
    const n = ++handReps.current;
    setTaps(n);
    if (n >= REPS) return endChair(now, false);
    tap();
    cue(counted(n));
  };

  /* ---------- Lo que ve la cámara ---------- */

  const onFrame = (frame: Frame, t: number) => {
    if (!camera || pausedNow.current || byHand || !focused || ended.current) return;
    const w = watch.current;
    if (s.kind === 'equilibrio' && mode === 'midiendo') {
      w.balance ??= new BalanceWatch();
      const before = w.balance.current;
      const next = w.balance.push(frame, t);
      if (next.kind === 'fin') return endPose(next.seconds, true);
      if (next.kind === 'perdido') {
        // Un hueco sin observación no puede acreditar los diez segundos.
        reset(false);
        onInterrupted('No veo tus pies. Al seguir esta postura la mide quien te acompaña.');
        return;
      }
      const tick = next.kind === 'contando' && before.kind === 'contando' && Math.floor(next.seconds) > Math.floor(before.seconds);
      if (next.kind !== before.kind) setBalance(next);
      if (tick && next.kind === 'contando' && next.seconds < HOLD) cue(counted(Math.floor(next.seconds)));
      return;
    }
    if (s.kind === 'silla-una' && mode === 'mira') {
      w.once ??= new ChairWatch(t, 1);
      const once = w.once.push(frame, t);
      if (once.stands >= 1) answerOnce(true);
      // Volviendo de caminar no te ve un rato: se empieza a mirar de nuevo, sin apuro.
      else if (once.lost) w.once = null;
      return;
    }
    if (s.kind === 'silla' && mode === 'mira' && chairCueReady && !voice.interacting && seatedForChair(frame)) {
      startChair(true);
      return;
    }
    if (s.kind === 'silla' && mode === 'midiendo' && w.chair) {
      const before = w.chair.current;
      const next = w.chair.push(frame, t);
      if (next.seconds !== null) {
        setChair(next);
        return endChair(next.seconds, true);
      }
      if (next.lost) return toHand(next.stands);
      if (next.stands > before.stands) {
        tap();
        cue(counted(next.stands));
      }
      if (next.stands !== before.stands || next.visible !== before.visible) setChair(next);
    }
  };

  const notWalking = () => {
    if (s.kind === 'marcha' && mode === 'mira' && !pausedNow.current && tries === 0) dispatch({ type: 'no-camina' });
  };
  const walkDone = () => {
    if (mode === 'mira' && !pausedNow.current) dispatch({ type: 'marcha-lista' });
  };
  const noBalance = () => { if (mode === 'mira') endPose(0, false); };
  const chairFailed = () => endChair(null, false);

  return {
    mode, since, byHand, balance, chair, taps, count, result, slow,
    reset, setByHand, setChairCueReady, onFrame, toHand: () => toHand(chair?.stands),
    startBalance, moved, noBalance, startWalk, arrived, notWalking, walkDone,
    answerOnce, startChair, stoodUp, chairFailed,
  };
}
