import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useReducer, useRef, useState } from 'react';
import { askCamera, smartCameraAvailable } from '../../../../modules/smart-camera';
import { useMe, useSession } from '../../../api/queries';
import { tap } from '../../../lib/feedback';
import { useForeground } from '../../../lib/use-foreground';
import { useVoice, useVoiceCommands } from '../../../lib/voice';
import type { Activity as Move, PhoneStand } from '../../../world/person-anim';
import type { ActivityProps } from '../types';
import { getPassport, setPassport, usePassport, weekOf, wheelToday } from './passport';
import { framingNeeds, RULES } from './pose';
import { routineCommands } from './routine-commands';
import { ROUTINES, START, counted, isWheel, reducer, restFor, sceneFor, stepsOf, usesPose, type Form } from './routine-model';
import type { WheelControl } from './routine-start';
import type { Wheel } from './wheel-routines';
import { RoutineSpeech } from './routine-speech';
import { needsCompany, routineNarration, wheelQuestion } from './routine-narration';

/** Los lugares para el celular que tu personaje enseña, uno por vuelta, hasta que eliges uno. */
const STANDS: readonly PhoneStand[] = ['silla', 'piso', 'mesa'];
/** Te ve entero este tiempo seguido: ya quedó bien puesto y se sigue solo (estás lejos del celular). */
const SETTLE_MS = 1500;
/**
 * Al poner el celular, la cámara 3D mira casi desde donde queda el celular (un poco
 * a la izquierda): se ve a tu personaje de frente caminar hasta él, dejarlo y volver.
 */
const PLACE_VIEW = -0.4;
let lastForm: { owner: string; form: Form } | null = null;

export function useRoutineController({ onComplete, say,execution }: ActivityProps) {
  const voice = useVoice();
  const me = useMe();
  const avatar = me.data?.avatar ?? DEFAULT_AVATAR;
  const routeFocused = useIsFocused();
  const foreground = useForeground();
  const focused = foreground && routeFocused;
  const plannedLevel=useRef(execution?.mode==='seated_upper_body'?'torso' as const:null).current;
  const owner = useSession().data?.user.id;
  const [form, setForm] = useState<Form>(() => plannedLevel ?? (lastForm?.owner === owner ? lastForm?.form : undefined) ?? 'sentado');
  const [selectedWheel, setSelectedWheel] = useState<{ wheel: Wheel; plus: boolean; again: boolean } | null>(null);
  const [withCamera, setWithCamera] = useState(false);
  const [s, dispatch] = useReducer(reducer, START);
  const list = ROUTINES[s.level];
  const p = s.phase;
  const i = 'i' in p ? p.i : 0;
  const ex = list[i]!;
  const next = list[i + 1];
  const phaseKey = `${p.kind}-${i}${p.kind === 'encuadre' && p.paused ? '-pausa' : ''}`;
  const steps = stepsOf(list, i, s.done);
  const saved = usePassport();
  const [pickingWheel, setPickingWheel] = useState(false);
  // Una letra dicha que no es la guardada espera tu «sí» (o que la toques): la voz no la cambia sola.
  const [proposed, setProposed] = useState<{ wheel: Wheel; plus: boolean } | null>(null);
  const [speechState, setSpeechState] = useState<{ phase: string; status: 'pending' | 'completed' | 'interrupted' } | null>(null);
  const speechStatus: 'idle' | 'pending' | 'completed' | 'interrupted' = speechState?.phase === phaseKey ? speechState.status : 'idle';
  const [speechAttempt, setSpeechAttempt] = useState(0);
  const [speech] = useState(() => new RoutineSpeech());
  const cue = useRef<Promise<boolean> | null>(null);
  const [cameraNote, setCameraNote] = useState<string | null>(null);
  const [stand, setStand] = useState<PhoneStand>('silla');
  // Lo informa la cámara: te ve entero (sin parpadeo), no te ve, o todavía no se sabe.
  const [seen, setSeen] = useState<boolean | null>(null);
  const cameraRequest = useRef(false);
  const mounted = useRef(true);
  const current = useRef({ p, routeFocused });
  current.current = { p, routeFocused };
  const busy = voice.interacting || voice.speaking;
  const guided = !usesPose(s);
  const poseCounts = usesPose(s) && (p.kind === 'ejercicio' || (p.kind === 'pausa' && p.resume === 'ejercicio'));
  const practiceActive = focused && !voice.interacting && p.kind === 'ejercicio';

  // En el descanso (también en su pausa) ya se prepara el que sigue: su lugar y su postura.
  const resting = p.kind === 'descanso' || (p.kind === 'pausa' && p.resume === 'descanso');
  const upcoming = resting && next ? next : ex;
  const framingPaused = p.kind === 'encuadre' && p.paused === true;
  const placing = p.kind === 'encuadre' && !framingPaused;
  let move: Move = restFor(upcoming);
  if ((p.kind === 'demostracion' && !busy) || p.kind === 'ejercicio') move = ex.move;
  // Mientras explica dónde ponerlo, lo hace: «primero lo ponemos así».
  if (placing) move = 'placePhone';
  if (p.kind === 'fin') move = 'cheer';
  if (!focused || voice.interacting) move = restFor(upcoming);
  const view = p.kind === 'fin' ? 0.3 : placing ? PLACE_VIEW : ex.view;
  const scene = placing ? 'silla' : sceneFor(upcoming);
  const company = needsCompany(s, upcoming);
  // Antes de empezar se pide ver lo de todos los ejercicios que se cuentan; después, lo del que toca.
  const duetMove = resting && next ? next.move : ex.move;
  const framing = useMemo(
    () => (placing ? framingNeeds(list.map((e) => e.move)) : RULES[duetMove]?.needs ?? null),
    [placing, list, duetMove],
  );

  // Bien puesto: si te ve entero un momento seguido, sigue solo al primer ejercicio.
  useEffect(() => {
    if (!placing || !focused || voice.interacting || seen !== true) return;
    const id = setTimeout(() => dispatch({ type: 'encuadrado' }), SETTLE_MS);
    return () => clearTimeout(id);
  }, [placing, focused, seen, voice.interacting]);

  useEffect(() => {
    if (!focused) dispatch({ type: 'descansar' });
  }, [focused, phaseKey]);

  const startLine = () => {
    const name = selectedWheel ? `rueda ${selectedWheel.wheel}${selectedWheel.plus ? ' más' : ''}` :
      ({ torso: 'torso y brazos', sentado: 'todo sentado', 'de-pie': 'sentado y de pie' } as const)[form];
    const company = selectedWheel?.plus ? ' Haz los ejercicios de pie con alguien cerca.' : '';
    return `Vamos con ${name}. Busca una silla firme sin ruedas, apoyada en la pared.${company} Respira normal. Si tienes dolor, mareo o falta de aire, detente. ¿Todo listo para empezar? Di sí o no.`;
  };
  // Las fases cambian por final real de audio, nunca por una estimación de duración.
  const announce = useEffectEvent(async () => {
    const text = p.kind === 'inicio' ? startLine() : routineNarration(s);
    return text ? say(text) : true;
  });
  useEffect(() => {
    if (!focused) return;
    let valid = true;
    setSpeechState({ phase: phaseKey, status: 'pending' });
    void speech.explain(announce, () => {
      if (!valid) return;
      if (p.kind === 'listo' || p.kind === 'preparado') dispatch({ type: 'narrado', phase: p.kind, i: p.i });
    }, cue.current ?? undefined).then((completed) => { if (valid) setSpeechState({ phase: phaseKey, status: completed ? 'completed' : 'interrupted' }); });
    return () => { valid = false; speech.cancel(); };
  }, [phaseKey, focused, speechAttempt, speech, form, selectedWheel]);

  const finish = useEffectEvent(() => {
    // Cada ejercicio cuenta una vez con todas sus series. La letra de la rueda no sale del celular:
    // ni su nombre ni cuántos ejercicios tiene (el puntaje va por cuartos y sin la cuenta).
    const share = steps.done.length / steps.total;
    onComplete(isWheel(s.level)
      ? { score: Math.round(share * 4) * 25, data: { nivel: 'rueda' } }
      : { score: Math.round(share * 100), data: { ejercicios: steps.done.length, nivel: s.level } });
  });
  useEffect(() => {
    if (p.kind !== 'fin' || !focused || busy || speechStatus === 'pending' || speechStatus === 'idle') return;
    const id = setTimeout(() => finish(), 2200);
    return () => clearTimeout(id);
  }, [p.kind, focused, busy, speechStatus]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; speech.cancel(); voice.stop(); };
  }, [speech, voice.stop]);

  const requestCamera = useEffectEvent(async () => {
    if (p.kind !== 'camara' || cameraRequest.current) return;
    voice.stop();
    cameraRequest.current = true;
    try {
      const ok = await askCamera({
        title: '¿Lo hacemos juntos?',
        message: 'La cámara funciona solo en tu celular. No se guarda ni se envía video. Puedes hacer la rutina sin cámara.',
      });
      if (!mounted.current || current.current.p.kind !== 'camara' || !current.current.routeFocused) return;
      setCameraNote(ok ? null : 'Seguimos sin cámara, con un ritmo de guía.');
      dispatch({ type: 'camara', enabled: ok });
    } catch {
      if (mounted.current && current.current.p.kind === 'camara' && current.current.routeFocused) {
        setCameraNote('Seguimos sin cámara, con un ritmo de guía.');
        dispatch({ type: 'camara', enabled: false });
      }
    } finally { cameraRequest.current = false; }
  });
  useEffect(() => {
    if (p.kind === 'camara' && routeFocused) void requestCamera();
  }, [p.kind, routeFocused]);
  const disableCamera = (failed: boolean) => {
    if (!s.camera) return;
    voice.stop();
    // Antes del primer ejercicio no hay nada en pausa: se sigue con el ritmo de guía.
    if (placing) setCameraNote(failed ? 'No pude usar la cámara. Seguimos sin cámara, con un ritmo de guía.' : 'Seguimos sin cámara, con un ritmo de guía.');
    else setCameraNote(failed
      ? 'No pude usar la cámara. Estamos en pausa; puedes seguir sin ella.'
      : 'Apagaste la cámara. Estamos en pausa; puedes seguir con un ritmo de guía.');
    dispatch({ type: 'camara-perdida' });
  };
  const cameraUnavailable = () => disableCamera(true);
  const toggleDuet = () => {
    if (s.camera) disableCamera(false);
    else setCameraNote('Esta rutina sigue sin cámara, con un ritmo de guía. Puedes elegir cámara al comenzar otra.');
  };

  // Un número nunca corta una explicación ni se acumula detrás de otros números.
  const countCue = (rep: number) => {
    if (cue.current || voice.speaking || voice.interacting) return;
    const text = ex.cue ? ex.cue(rep) : counted(rep);
    if (!text) return;
    const pending = say(text).catch(() => false);
    cue.current = pending;
    void pending.finally(() => { if (cue.current === pending) cue.current = null; });
  };
  const onPoseRep = (n: number) => {
    if (!practiceActive || !poseCounts || !Number.isInteger(n) || n !== s.reps + 1) return;
    tap();
    if (n < ex.reps) countCue(n);
    dispatch({ type: 'rep', n });
  };
  const onAvatarRep = (n: number) => {
    if (!focused || voice.interacting || !Number.isInteger(n) || n < 1) return;
    // Terminó de enseñar un lugar para el celular: muestra el siguiente, salvo que elegiste uno.
    if (placing) setStand((at) => STANDS[(STANDS.indexOf(at) + 1) % STANDS.length]!);
    if (p.kind === 'demostracion') dispatch({ type: 'demostrado' });
    else if (practiceActive && guided) {
      const rep = s.guidedReps + 1;
      if (rep < ex.reps) countCue(rep);
      dispatch({ type: 'ritmo' });
    }
  };
  const pause = () => { speech.cancel(); voice.stop(); setSeen(null); dispatch({ type: 'descansar' }); };
  const resume = () => { voice.stop(); setCameraNote(null); dispatch({ type: 'seguir' }); };
  const startPractice = () => { speech.cancel(); voice.stop(); setCameraNote(null); dispatch({ type: 'ya' }); };
  const placed = () => { voice.stop(); dispatch({ type: 'encuadrado' }); };
  const demonstrate = () => { speech.cancel(); voice.stop(); setCameraNote(null); dispatch({ type: 'explicado' }); };
  const repeatInstruction = () => {
    voice.stop();
    setCameraNote(null);
    if (p.kind === 'listo') setSpeechAttempt((n) => n + 1);
    else dispatch({ type: 'repetir' });
  };

  const selectForm = (level: Form) => {
    if (p.kind !== 'inicio' || (plannedLevel && level !== plannedLevel)) return;
    setForm(level);
    setSelectedWheel(null);
    setPickingWheel(false);
    setProposed(null);
  };
  const selectWheel = (pick: { wheel: Wheel; plus: boolean }, again = false) => {
    if (p.kind !== 'inicio' || plannedLevel) return;
    setSelectedWheel({ ...pick, again });
    setPickingWheel(false);
    setProposed(null);
  };
  const start = () => {
    if (p.kind !== 'inicio' || pickingWheel) return;
    voice.stop();
    const camera = smartCameraAvailable && withCamera;
    if (!selectedWheel) {
      if (owner && !plannedLevel) lastForm = { owner, form };
      dispatch({ type: 'empezar', level: form, withCamera: camera });
      return;
    }
    // Otra letra se hace solo hoy. Volver a elegir la propia permite reiniciar tras doce semanas.
    const previous = getPassport();
    const today = wheelToday(previous, selectedWheel, new Date(), selectedWheel.again);
    if (today.saved !== previous) setPassport(today.saved);
    dispatch({ type: 'empezar', level: today.wheel, plan: { plus: today.plus, week: today.week }, withCamera: camera });
  };
  const notReady = () => {
    if (p.kind === 'inicio') void say('Está bien. Empezamos cuando tengas todo listo.');
  };
  const openWheels = () => {
    if (p.kind !== 'inicio' || plannedLevel) return;
    voice.stop();
    setProposed(null);
    setPickingWheel(true);
    void say(saved ? 'Tu letra está marcada. Tócala, o elige otra para hoy.' : '¿Qué letra te dieron? Está en tu pasaporte de ejercicios.');
  };
  // Mi prueba física calcula o cambia la letra; al volver, la guardada ya aparece resaltada.
  const findLetter = () => { voice.stop(); router.push('/actividad/terapia'); };
  const closeWheels = () => { setPickingWheel(false); setProposed(null); };
  // Por voz: «mi rueda» o la misma letra empiezan; otra letra se muestra y espera tu «sí».
  const heardWheel = (pick: 'mia' | { wheel: Wheel; plus: boolean }) => {
    if (p.kind !== 'inicio' || plannedLevel) return;
    if (pick === 'mia') return saved ? selectWheel(saved) : openWheels();
    if (saved && saved.wheel === pick.wheel && saved.plus === pick.plus) return selectWheel(saved);
    voice.stop();
    setPickingWheel(true);
    setProposed(pick);
    void say(wheelQuestion(pick));
  };
  const wheel: WheelControl = {
    saved, week: saved ? weekOf(saved, new Date()) : null, picking: pickingWheel, proposed,
    open: openWheels, close: closeWheels, choose: (pick) => selectWheel(pick, true), findLetter,
  };

  const commands = routineCommands(s, {
    dispatch, selectForm, start, notReady,
    chooseCamera: (enabled) => { if (smartCameraAvailable) setWithCamera(enabled); },
    pause, resume, startPractice, placed, demonstrate, repeatInstruction,
    stopCamera: () => disableCamera(false),
    finish: () => { voice.stop(); dispatch({ type: 'terminar' }); },
    wheel: heardWheel, confirmWheel: () => { if (proposed) selectWheel(proposed, true); }, closeWheels, findLetter,
  }, plannedLevel, { picking: pickingWheel, proposed: proposed !== null }, smartCameraAvailable);
  useVoiceCommands(commands, focused && p.kind !== 'fin');

  return { avatar, focused, s, dispatch, list, p, i, ex, next, phaseKey, move, view, scene, steps, wheel, company, plannedLevel, form, selectedWheel,
    withCamera, setWithCamera, selectForm, start, notReady, framingPaused,
    duet: s.camera, cameraNote, toggleDuet, cameraUnavailable,
    placing, stand, placed, framing, duetMove, seen, onSeen: setSeen,
    poseCounts, guided, guidedReps: s.guidedReps, onAvatarRep, onPoseRep,
    choosing: p.kind === 'inicio', speechStatus, busy, practiceActive,
    demonstrate, startPractice, repeatInstruction, pause, resume };
}
