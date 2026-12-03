import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { askCamera, smartCameraAvailable } from '../../../../modules/smart-camera';
import { useMe } from '../../../api/queries';
import { success } from '../../../lib/feedback';
import { useForeground } from '../../../lib/use-foreground';
import { useVoice, useVoiceCommands } from '../../../lib/voice';
import type { Activity as Move, PhoneStand } from '../../../world/person-anim';
import type { ActivityProps } from '../types';
import { saveLetter } from './passport';
import { P, RULES } from './pose';
import { therapyCommands } from './therapy-commands';
import { type FallRisk, passportFor, POSES, type Pose } from './sppb';
import { type Flow, flowReducer, START, timesOf } from './therapy-flow';
import type { Stage } from './therapy-parts';
import { useTherapyMeasurement } from './use-therapy-measurement';
import { lineFor, PLACE_PHONE, SAY, THERAPY_SAFETY } from './therapy-speech';

/*
 * Coordina la preparación, la cámara y los pasos de Mi prueba física. Tu personaje hace y dice cada paso; la cámara
 * mide lo que puede de verdad (el equilibrio y la silla, ver therapy-sensing)
 * y siempre queda un toque para marcarlo a mano. Los 4 metros los cronometra
 * quien acompaña. «Descansar», o decir que algo duele, pone pausa: lo que se
 * estaba midiendo se vuelve a hacer al seguir. Terapia.tsx solo compone.
 */

/** Antes de la prueba: tu letra, elegir la que te dieron, la cámara y dónde poner el celular. */
export type Setup = 'inicio' | 'letras' | 'camara' | 'encuadre' | null;
/** Lo que tiene que verse entero (de pie o sentado): de la cabeza a los tobillos. */
const BODY: readonly number[] = [P.nose, P.shoulderL, P.shoulderR, P.hipL, P.hipR, P.kneeL, P.kneeR, P.ankleL, P.ankleR];
/** Te ve entero este tiempo seguido: el celular quedó bien puesto y se sigue solo. */
const SETTLE_MS = 1500;
const MOVE_OF: Record<Pose, Move> = { juntos: 'sppbSideBySide', semi: 'sppbSemiTandem', tandem: 'sppbTandem' };
const STANDS: readonly PhoneStand[] = ['silla', 'piso', 'mesa'];

export const stageOf = (f: Flow): Stage => {
  const k = f.step.kind;
  return k === 'equilibrio' || k === 'inicio' ? 0 : k === 'marcha' ? 1 : k === 'silla-una' || k === 'silla' ? 2 : 3;
};

export function useTherapy({ onComplete, say }: Pick<ActivityProps, 'onComplete' | 'say'>) {
  const voice = useVoice();
  const me = useMe();
  const avatar = me.data?.avatar ?? DEFAULT_AVATAR;
  const routeFocused = useIsFocused();
  const focused = useForeground() && routeFocused;
  const [flow, dispatch] = useReducer(flowReducer, START);
  const s = flow.step;
  const [setup, setSetup] = useState<Setup>('inicio');
  const [camera, setCamera] = useState(false);
  /** En pausa: la pediste (o dijiste que algo duele), o la cámara dejó de funcionar a mitad de una prueba. */
  const [halt, setHalt] = useState<'descanso' | 'camara' | null>(null);
  const paused = halt !== null;
  const [seen, setSeen] = useState<boolean | null>(null);
  const [stand, setStand] = useState<PhoneStand>('silla');
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const asking = useRef(false);
  const mounted = useRef(true);
  const stillOnRoute = useRef(routeFocused);
  stillOnRoute.current = routeFocused;
  const pausedNow = useRef(false);
  const savingNow = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      voice.stop();
    };
  }, [voice.stop]);

  const stepKey = `${s.kind}-${s.kind === 'equilibrio' ? s.pose : ''}-${flow.demo}`;
  const measurement = useTherapyMeasurement({
    step: s, stepKey, tries: flow.tries.length, camera, focused, paused, pausedNow, voice, say, dispatch,
    onInterrupted: (text) => {
      pausedNow.current = true;
      voice.stop();
      setNote(text);
      setHalt('descanso');
    },
  });
  const { reset, mode, byHand, setByHand, setChairCueReady, toHand } = measurement;

  /* ---------- Lo que dice tu personaje ---------- */

  const speechKey = halt ? `pausa-${halt}` : setup ? `setup-${setup}` : `${stepKey}-${flow.tries.length}-${mode === 'mira' ? 'mira' : 'mide'}`;
  const balanceCamera = s.kind === 'equilibrio' && camera;
  const narrate = useEffectEvent(async () => {
    if (halt) return say(halt === 'camara' ? SAY.sinCamara : SAY.pausa);
    if (setup && SETUP_LINE[setup]) return say(SETUP_LINE[setup]);
    const line = mode === 'mira' && s.kind !== 'riesgo' ? lineFor(flow, balanceCamera) : null;
    return line ? say(line) : false;
  });
  useEffect(() => {
    if (!focused) return;
    let current = true;
    void narrate().then((played) => {
      if (current && played && !pausedNow.current && !setup && s.kind === 'silla' && mode === 'mira') setChairCueReady(true);
    }).catch(() => undefined);
    return () => { current = false; };
  }, [speechKey, focused, balanceCamera]);
  /* ---------- Antes de empezar ---------- */

  // Con o sin cámara: de entrada, sin; al repetir la prueba queda lo que elegiste.
  const [cameraChoice, setCameraChoice] = useState(false);
  const begin = (withCamera: boolean) => {
    setCamera(withCamera);
    setByHand(!withCamera);
    if (withCamera) return setSetup('encuadre');
    setSetup(null);
    dispatch({ type: 'empezar' });
  };
  const start = async (withCamera = false) => {
    if (setup !== 'inicio' || asking.current || !focused || pausedNow.current) return;
    voice.stop();
    setNote(null);
    if (!withCamera || !smartCameraAvailable) return begin(false);
    asking.current = true;
    setSetup('camara');
    try {
      const ok = await askCamera({
        title: '¿Lo hacemos juntos?',
        message: 'La cámara funciona solo en tu celular. No se guarda ni se envía video. Puedes hacer la prueba sin cámara.',
      });
      if (!mounted.current || !stillOnRoute.current) return;
      if (!ok) setNote('Seguimos sin cámara: lo marca quien te acompaña.');
      begin(ok);
    } catch {
      if (mounted.current && stillOnRoute.current) {
        setNote('Seguimos sin cámara: lo marca quien te acompaña.');
        begin(false);
      }
    } finally {
      asking.current = false;
    }
  };
  const notReady = () => { if (setup === 'inicio') void say('Está bien. Empezamos cuando tengas todo listo.'); };
  const placed = () => {
    if (setup !== 'encuadre' || pausedNow.current || !focused) return;
    voice.stop();
    setSetup(null);
    dispatch({ type: 'empezar' });
  };
  // Bien puesto: si te ve entero un momento seguido, sigue solo.
  useEffect(() => {
    if (setup !== 'encuadre' || !focused || paused || voice.interacting || seen !== true) return;
    const id = setTimeout(placed, SETTLE_MS);
    return () => clearTimeout(id);
  }, [setup, focused, seen, paused, voice.interacting]);
  const example = () => {
    if (setup !== 'inicio') return;
    voice.stop();
    setSetup(null);
    dispatch({ type: 'ejemplo' });
  };
  const again = () => {
    if (savingNow.current) return;
    reset(false);
    setCamera(false);
    setSeen(null);
    voice.stop();
    setNote(null);
    setSetup('inicio');
    dispatch({ type: 'repetir' });
  };
  const pickLetter = (pick: Parameters<typeof saveLetter>[0]) => {
    saveLetter(pick);
    success();
    setSetup('inicio');
  };

  /* ---------- Cada prueba ---------- */

  const pose: Pose | null = s.kind === 'equilibrio' ? POSES[s.pose]! : null;
  /** Sin cámara desde ahora (no se pudo usar, o la apagaste): lo que falte lo marca quien acompaña. */
  const dropCamera = (failed: boolean) => {
    if (!camera) return;
    voice.stop();
    setCamera(false);
    setSeen(null);
    setNote(failed ? 'No pude usar la cámara: lo marca quien te acompaña.' : 'Cámara apagada: lo marca quien te acompaña.');
    if (setup === 'encuadre') {
      setSetup(null);
      dispatch({ type: 'empezar' });
      return;
    }
    if (!failed || setup) return toHand();
    // Se cortó a mitad de una prueba: pausa, y al seguir se hace a mano desde el comienzo.
    if (s.kind === 'letra' || s.kind === 'riesgo' || s.kind === 'marcha') return toHand();
    reset(false);
    pausedNow.current = true;
    setHalt('camara');
  };
  /* ---------- Pausa ---------- */

  const pause = () => {
    if (setup === 'camara' || setup === 'inicio' || setup === 'letras' || (!setup && (s.kind === 'letra' || s.kind === 'riesgo'))) return;
    if (pausedNow.current) return;
    pausedNow.current = true;
    voice.stop();
    setHalt('descanso');
    if (mode !== 'hecho') reset(camera && !byHand);
  };
  const pauseOnBlur = useEffectEvent(pause);
  useEffect(() => {
    if (!focused) pauseOnBlur();
  }, [focused, stepKey, setup]);
  const resume = () => {
    if (!focused) return;
    voice.stop();
    pausedNow.current = false;
    setHalt(null);
  };

  const openLetters = () => setSetup('letras');
  const closeLetters = () => setSetup('inicio');
  const saveCurrent = () => { if (!flow.demo && s.kind === 'letra') void save(passportFor(timesOf(flow), flow.risk)); };

  useVoiceCommands(therapyCommands({ setup, step: s.kind, mode, paused, camera, cameraAvailable: smartCameraAvailable, chosenCamera: cameraChoice, tries: flow.tries.length, demo: flow.demo }, {
    pause, resume, start: (withCamera) => void start(withCamera), notReady, example, placed, cameraOff: () => dropCamera(false),
    openLetters, closeLetters, pickLetter, again, save: saveCurrent,
    ...measurement,
  }), focused);

  /* ---------- Tu personaje en escena ---------- */

  let move: Move = 'seatedRest';
  let scene: 'silla' | 'camino' = 'silla';
  let view = 0.45;
  if (setup === 'encuadre') {
    move = 'placePhone';
    view = -0.4;
  } else if (setup) move = 'seatedRest';
  else if (pose) {
    // De pie en el sendero, sin la silla delante de los pies: de frente se ven juntos; de costado, uno delante del otro.
    scene = 'camino';
    move = MOVE_OF[pose];
    view = pose === 'juntos' ? 0.35 : 0.55;
  } else if (s.kind === 'marcha') {
    scene = 'camino';
    move = 'walk';
    // Casi de frente: viene caminando hacia ti (de costado, los setos del sendero lo tapan).
    view = 0.25;
  } else if (s.kind === 'silla-una' || s.kind === 'silla') move = mode === 'cuenta' || mode === 'hecho' ? 'seatedRest' : 'sppbChairStand';
  else if (s.kind === 'letra') {
    move = flow.demo ? 'talk' : 'cheer';
    view = 0.3;
  }
  if (paused || voice.interacting || !focused) move = scene === 'camino' ? 'idle' : 'seatedRest';
  const onAvatarRep = () => {
    if (setup === 'encuadre' && !paused) setStand((at) => STANDS[(STANDS.indexOf(at) + 1) % STANDS.length]!);
  };

  /* ---------- La letra ---------- */

  const save = async (pick: Parameters<typeof saveLetter>[0]) => {
    if (savingNow.current) return;
    savingNow.current = true;
    setSaving(true);
    saveLetter(pick);
    // A la API va solo que se hizo la prueba: la letra queda en el celular.
    const ok = await Promise.resolve(onComplete({ data: { prueba: 'hecha' } })).catch(() => false);
    if (ok === false && mounted.current) { savingNow.current = false; setSaving(false); }
  };

  // La cámara mira solo al poner el celular y en lo que mide (el equilibrio y la silla).
  const watching = camera && (setup === 'encuadre' || (!setup && (s.kind === 'equilibrio' || s.kind === 'silla-una' || s.kind === 'silla')));
  const needs = setup === 'encuadre' || s.kind === 'equilibrio' ? BODY : (RULES.sitToStand?.needs ?? BODY);

  return {
    avatar,
    focused,
    flow,
    s,
    pose,
    setup,
    camera,
    ...measurement,
    paused,
    stand,
    note,
    saving,
    move,
    scene,
    view,
    onAvatarRep,
    watching,
    needs,
    onSeen: setSeen,
    cameraLost: () => dropCamera(true),
    cameraOff: () => dropCamera(false),
    start,
    cameraChoice,
    setCameraChoice,
    notReady,
    example,
    again,
    openLetters,
    closeLetters,
    pickLetter,
    pause,
    resume,
    answerRisk: (risk: FallRisk) => dispatch({ type: 'riesgo', risk }),
    save,
  };
}

export type Therapy = ReturnType<typeof useTherapy>;

const SETUP_LINE: Record<NonNullable<Setup>, string> = { inicio: THERAPY_SAFETY, letras: SAY.manual, camara: '', encuadre: PLACE_PHONE };
