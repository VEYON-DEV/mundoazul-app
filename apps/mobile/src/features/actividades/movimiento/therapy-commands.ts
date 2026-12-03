import { movementReply } from './movement-reply';
import { normalize, type VoiceCommand } from '../../../lib/voice/commands';
import { needsMovementPause, wantsRest } from './movement-safety';
import { PASSPORTS, passportLabel, type Passport } from './passport-model';
import { wheelAnswer } from './routine-answers';
import type { Step } from './therapy-flow';
import type { Setup } from './use-therapy';
import type { Mode } from './use-therapy-measurement';

interface Context {
  setup: Setup;
  step: Step['kind'];
  mode: Mode;
  paused: boolean;
  camera: boolean;
  cameraAvailable: boolean;
  /** Lo que está marcado en pantalla: «sí» o «empezar» arrancan con esa opción. */
  chosenCamera?: boolean;
  tries: number;
  demo: boolean;
}

interface Actions {
  pause(): void;
  resume(): void;
  start(withCamera: boolean): void;
  notReady(): void;
  example(): void;
  placed(): void;
  cameraOff(): void;
  openLetters(): void;
  closeLetters(): void;
  pickLetter(pick: Pick<Passport, 'wheel' | 'plus'>): void;
  startBalance(): void;
  noBalance(): void;
  notWalking(): void;
  walkDone(): void;
  answerOnce(ok: boolean): void;
  startChair(): void;
  chairFailed(): void;
  again(): void;
  save(): void;
}

/** Deja los eventos que marcan el cronómetro en manos de quien observa físicamente la prueba. */
export function therapyCommands(c: Context, a: Actions): VoiceCommand[] {
  const ready = ['listo', 'ya', 'ya esta', 'estoy listo', 'vamos', 'iniciar', 'empezar', 'comenzar', 'siguiente'];
  const doneWalking = c.step === 'marcha' && c.mode === 'mira' && c.tries > 0 && !c.paused
    ? movementReply(['seguir', 'siguiente', 'una vez basta', 'un intento basta'], 'Un intento basta', a.walkDone)
    : null;
  const stop: VoiceCommand = {
    phrases: ['descansar', 'pausa', 'descanso', 'detente', 'para', 'parar', 'basta'],
    label: 'Pausa',
    safety: (text) => needsMovementPause(text) || (!doneWalking?.accepts?.(normalize(text)) && wantsRest(text)),
    run: a.pause,
  };
  const off: VoiceCommand = { phrases: ['sin camara', 'apaga la camara', 'deja de verme'], label: 'Sin cámara', run: a.cameraOff };
  if (c.paused) return [stop, movementReply(['seguir', 'continuar', 'sigamos', 'listo', 'ya'], 'Seguir', a.resume), ...(c.camera ? [off] : [])];
  if (c.setup === 'inicio') return [
    movementReply(['si', ...ready, 'iniciar la prueba'], 'Empezar', () => a.start(c.cameraAvailable && c.chosenCamera === true)),
    movementReply(['empezar sin camara', 'si sin camara'], 'Sin cámara', () => a.start(false)),
    ...(c.cameraAvailable ? [movementReply(['si con camara', 'empezar con camara'], 'Con cámara', () => a.start(true))] : []),
    movementReply(['no', 'aun no', 'no aun no', 'todavia no'], 'Aún no', a.notReady),
    { phrases: ['ver ejemplo', 'un ejemplo', 'muestrame un ejemplo'], label: 'Ver ejemplo', run: a.example },
    { phrases: ['elegir mi letra', 'tu letra', 'mi letra', 'cambiar mi letra'], label: 'Tu letra', run: a.openLetters },
  ];
  if (c.setup === 'letras') return [
    { phrases: ['volver a la prueba', 'atras'], label: 'Volver a la prueba', run: a.closeLetters },
    ...PASSPORTS.map((p): VoiceCommand => ({
      phrases: ({ A: ['a'], B: ['b', 'be'], C: ['c', 'ce', 'se'], D: ['d', 'de'] }[p.wheel]).flatMap((name) =>
        [name, `la ${name}`, `letra ${name}`, `rueda ${name}`].map((text) => text + (p.plus ? ' mas' : ''))),
      label: passportLabel(p),
      accepts: (text) => {
        const pick = wheelAnswer(text, true);
        return pick !== null && pick !== 'mia' && pick.wheel === p.wheel && pick.plus === p.plus;
      },
      run: () => a.pickLetter(p),
    })),
  ];
  if (c.setup === 'camara' || c.step === 'riesgo') return [];
  if (c.setup === 'encuadre') return [stop, off, movementReply(ready, 'Listo', a.placed)];
  if (c.step === 'letra') return c.demo
    ? [{ phrases: ['hacer mi prueba', 'empezar mi prueba'], label: 'Hacer mi prueba', run: a.again }]
    : [
      { phrases: ['guardar mi letra', 'guardar la letra'], label: 'Guardar mi letra', run: a.save },
      { phrases: ['repetir la prueba', 'hacer mi prueba otra vez'], label: 'Repetir la prueba', run: a.again },
    ];
  const commands = [stop, ...(c.camera ? [off] : [])];
  if (c.step === 'equilibrio' && c.mode === 'mira') commands.push(
    ...(c.camera ? [movementReply(ready, 'Listo', a.startBalance)] : []),
    movementReply(['no puede', 'no puedo con esta postura'], 'No puede', a.noBalance),
  );
  if (c.step === 'marcha' && c.mode === 'mira') commands.push(doneWalking
    ?? movementReply(['no puede caminar', 'no puedo caminar'], 'No puede', a.notWalking));
  if (c.step === 'silla-una') commands.push(
    movementReply(['si pude', 'si pudo', 'lo hice'], 'Sí pudo', () => a.answerOnce(true)),
    movementReply(['no pude', 'no pudo'], 'No pudo', () => a.answerOnce(false)),
  );
  if (c.step === 'silla' && c.mode === 'mira') commands.push(movementReply(ready, 'Listo', a.startChair));
  if (c.step === 'silla' && c.mode !== 'hecho') commands.push(movementReply(['no pudo', 'no pude'], 'No pudo', a.chairFailed));
  return commands;
}
