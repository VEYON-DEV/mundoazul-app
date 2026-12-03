import { movementReply } from './movement-reply';
import { normalize, type VoiceCommand } from '../../../lib/voice/commands';
import { needsMovementPause, wantsRest } from './movement-safety';
import { PASSPORTS, passportLabel } from './passport-model';
import { wheelAnswer } from './routine-answers';
import type { Action, Form, State, Level } from './routine-model';
import type { Wheel } from './wheel-routines';

interface Handlers {
  dispatch: (action: Action) => void;
  selectForm: (level: Form) => void;
  start: () => void;
  notReady: () => void;
  findLetter: () => void;
  chooseCamera: (enabled: boolean) => void;
  pause: () => void;
  resume: () => void;
  startPractice: () => void;
  /** El celular ya quedó puesto: sigue al primer ejercicio. */
  placed: () => void;
  demonstrate: () => void;
  repeatInstruction: () => void;
  stopCamera: () => void;
  finish: () => void;
  /** «Mi rueda» (la guardada, o elegir letra) o una letra dicha. */
  wheel: (pick: 'mia' | { wheel: Wheel; plus: boolean }) => void;
  /** Con la lista de letras a la vista: confirmar la letra propuesta o volver a las formas. */
  confirmWheel: () => void;
  closeWheels: () => void;
}

/** Lo que se ve al empezar: las formas, o la lista de letras con una propuesta por confirmar. */
export interface WheelView {
  picking: boolean;
  proposed: boolean;
}

/** Cómo puede sonar cada letra: «be», «ce», «de». */
const SOUNDS: Record<Wheel, string[]> = { A: ['a'], B: ['b', 'be'], C: ['c', 'ce', 'se'], D: ['d', 'de'] };

/** La rueda de tu doctora: solo lo que wheelAnswer entiende sin dudas. Con la lista a la vista, basta la letra. */
const WHEEL_COMMANDS = (h: Handlers, view: WheelView): VoiceCommand[] => [
  { phrases: ['mi rueda', 'mi rueda de ejercicios', 'rueda de mi doctora', 'pasaporte'], label: 'Mi rueda', accepts: (text) => wheelAnswer(text) === 'mia', run: () => h.wheel('mia') },
  ...PASSPORTS.map((p): VoiceCommand => ({
    phrases: SOUNDS[p.wheel].flatMap((v) => (p.plus ? [' mas', ' plus'] : ['']).flatMap((more) => [
      `rueda ${v}${more}`, `letra ${v}${more}`, ...(view.picking ? [`${v}${more}`, `la ${v}${more}`] : []),
    ])),
    label: `Rueda ${passportLabel(p)}`,
    accepts: (text) => {
      const a = wheelAnswer(text, view.picking);
      return a !== null && a !== 'mia' && a.wheel === p.wheel && a.plus === p.plus;
    },
    run: () => h.wheel(p),
  })),
  ...(view.proposed ? [{ phrases: ['si', 'si esa', 'esa', 'si esa es', 'correcto'], label: 'Sí, esa', accepts: (text: string) => /^(?:si|si esa(?: es)?|esa|esa es|correcto)(?: por favor)?$/.test(text), run: h.confirmWheel }] : []),
  ...(view.picking ? [{ phrases: ['otras formas', 'otra forma', 'cancelar'], label: 'Otras formas', run: h.closeWheels }] : []),
];

/** Solo las órdenes posibles son locales; las demás llegan al asistente para orientar. */
export function routineCommands(s: State, h: Handlers,plannedLevel:Level|null=null,wheels:WheelView={picking:false,proposed:false}, cameraAvailable = false): VoiceCommand[] {
  const kind = s.phase.kind;
  if (kind === 'fin') return [];
  const commands: VoiceCommand[] = [
    { phrases: ['descansar', 'pausa', 'descanso', 'detente', 'para', 'parar', 'basta'], label: 'Pausa', safety: (text) => needsMovementPause(text) || wantsRest(text), run: h.pause },
  ];
  if (kind === 'inicio') return [...commands, ...[
    { phrases: ['torso', 'torso y brazos', 'solo brazos', 'de la cintura para arriba'], label: 'Torso y brazos', run: () => h.selectForm('torso') },
    { phrases: ['de pie', 'sentado y de pie', 'parado'], label: 'Sentado y de pie', run: () => h.selectForm('de-pie') },
    { phrases: ['sentado', 'todo sentado', 'quiero sentado'], label: 'Sentado', run: () => h.selectForm('sentado') },
  ].filter(command => !plannedLevel || command.label === 'Torso y brazos'),
    ...(plannedLevel ? [] : WHEEL_COMMANDS(h, wheels)),
    ...(wheels.picking ? [
      { phrases: ['no se mi letra', 'cambiar mi letra'], label: 'Buscar mi letra', run: h.findLetter },
    ] : [
      movementReply(['si', 'si empecemos', 'empezar', 'comenzar', 'todo listo', 'listo', 'vamos'], 'Sí, empezar', h.start),
      movementReply(['no', 'aun no', 'no aun no', 'todavia no'], 'No, aún no', h.notReady),
      ...(cameraAvailable ? [
        movementReply(['sin camara', 'prefiero sin camara', 'no quiero camara', 'solo guia'], 'Sin cámara', () => h.chooseCamera(false)),
        movementReply(['con camara', 'activar camara', 'quiero usar la camara'], 'Con cámara', () => h.chooseCamera(true)),
      ] : []),
    ]),
  ];
  if (kind === 'camara') return commands;
  if (kind === 'encuadre' && s.phase.paused) return [...commands,
    movementReply(['listo', 'ya', 'seguir', 'continuar'], 'Seguir', h.resume),
    { phrases: ['sin camara', 'apaga la camara', 'solo guia'], label: 'Seguir sin cámara', run: h.stopCamera },
  ];
  if (kind === 'encuadre') return [...commands,
    movementReply(['listo', 'ya', 'ya esta', 'ya estoy', 'vamos', 'seguir', 'comenzar'], 'Listo', h.placed),
    { phrases: ['sin camara', 'apaga la camara', 'solo guia'], label: 'Seguir sin cámara', run: h.stopCamera },
  ];
  commands.push({ phrases: ['terminar rutina', 'terminar'], label: 'Terminar rutina', run: h.finish });
  if (s.camera) commands.push({
    phrases: ['sin camara', 'apaga la camara', 'deja de verme', 'solo guia'], label: 'Seguir sin cámara',
    accepts: (text) => /^(?:sin camara|apaga (?:la )?camara|deja de verme|solo guia|prefiero sin camara|no quiero que me veas)(?: por favor)?$/.test(normalize(text)),
    run: h.stopCamera,
  });
  if (kind === 'listo') commands.push({ phrases: ['ver demostracion', 'muestrame'], label: 'Ver demostración', run: h.demonstrate });
  if (kind === 'listo' || kind === 'demostracion' || kind === 'preparado')
    commands.push({ phrases: ['repite la explicacion', 'explicame otra vez'], label: 'Repetir explicación', run: h.repeatInstruction });
  // Comenzar también corta la explicación o la demostración: nunca hay que esperarlas.
  if (kind === 'listo' || kind === 'demostracion' || kind === 'preparado')
    commands.push(movementReply(['vamos', 'iniciar', 'comenzar', 'empezar', 'estoy listo', 'listo', 'ya', 'lo hago contigo'], 'Iniciar', h.startPractice));
  if (kind === 'pausa' || kind === 'descanso') commands.push(movementReply(['seguir', 'continuar', 'sigamos', 'listo', 'ya'], 'Seguir', h.resume));
  if (kind === 'descanso') commands.push(movementReply(['siguiente', 'otro ejercicio', 'siguiente serie'], 'Siguiente', () => h.dispatch({ type: 'siguiente' })));
  if (kind === 'comprobacion') commands.push(
    movementReply(['si', 'si lo hice', 'lo hice', 'ya lo hice'], 'Lo hice', () => h.dispatch({ type: 'hecho' })),
    {
      ...movementReply(['repetir ejercicio', 'repetir', 'repetirlo', 'repetir esta', 'no', 'no lo hice'], 'Repetir ejercicio', () => h.dispatch({ type: 'repetir' })),
      preferOnTie: true,
    },
  );
  return commands;
}
