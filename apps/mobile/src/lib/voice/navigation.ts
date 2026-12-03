import { ACTIVITIES, ISLANDS, type AssistantTarget } from '@mundoazul/shared';
import { normalize, type VoiceCommand } from './commands';
import { CAMERA_ROUTE } from './navigation-destinations';

const SCREENS = [
  { screen: 'mundo', label: 'Mundos', phrases: ['mi mundo', 'mis mundos'] },
  { screen: 'yo', label: 'Yo', phrases: ['mi perfil', 'mi casa', 'volver a mi casa'] },
] as const;

/** El registro de contenido es también el catálogo de destinos de voz. */
export function navigationCommands(go: (target: AssistantTarget) => void, screen = '', openCamera?: () => void): VoiceCommand[] {
  // Una coincidencia aproximada con «escribir» puede ser una pregunta ajena a la actividad.
  const explicit = (phrases: readonly string[]) => {
    const targets = new Set(phrases.map(normalize));
    return (text: string) => targets.has(text) || targets.has(text.replace(/^(?:abre |abrir |quiero ir al |ir al |llevame al )/, ''));
  };
  const rewards = ['mi progreso', 'ver mi progreso', 'mis logros', 'ver mis logros', 'mis premios', 'ver mis premios'];
  const cameraPhrases = ['mira esto', 'te quiero mostrar algo', 'quiero mostrarte algo', 'abre la camara', 'abrir la camara'];
  return [
    ...(openCamera && screen !== CAMERA_ROUTE ? [{
      phrases: cameraPhrases, label: 'Abrir la cámara', accepts: (text: string) => cameraPhrases.includes(text), run: openCamera,
    }] : []),
    ...(screen.startsWith('/actividad/') ? [] : [{
      phrases: rewards, label: 'Mis premios', accepts: (text: string) => rewards.includes(text),
      run: () => go({ kind: 'screen', screen: 'avance' }),
    }]),
    {phrases:['mi ficha','abre mi ficha'],label:'Mi ficha',run:()=>go({kind:'notebook',page:'facts'})},
    {phrases:['mis objetivos','abre mis objetivos'],label:'Mis objetivos',run:()=>go({kind:'notebook',page:'goals'})},
    {phrases:['mis notas','abre mis notas'],label:'Mis notas',run:()=>go({kind:'notebook',page:'notes'})},
    ...ACTIVITIES.map((a) => ({
      phrases: [a.title, ...(a.voicePhrases ?? [])], label: a.title,
      ...(a.island === 'conocimiento' ? { accepts: explicit([a.title, ...(a.voicePhrases ?? [])]) } : {}),
      run: () => go({ kind: 'activity', activityId: a.id }),
    })),
    ...ISLANDS.map((i) => ({
      phrases: [i.name, `isla ${i.id}`, `isla ${i.name}`],
      ...(i.id === 'conocimiento' ? { accepts: explicit([i.name, `isla ${i.id}`, `isla ${i.name}`]) } : {}),
      label: i.name, run: () => go({ kind: 'island', islandId: i.id }),
    })),
    ...SCREENS.map(({ screen, label, phrases }) => ({
      phrases: [...phrases], label, run: () => go({ kind: 'screen', screen }),
    })),
  ];
}

export function declinesAction(text: string): boolean {
  return /\bno (?:quiero|vayas|vamos|me lleves|abrir|abras|hacer)\b/.test(normalize(text));
}
