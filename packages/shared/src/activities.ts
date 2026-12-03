import type { IslandId } from './islands.js';

/** Catálogo único: app, navegación por voz y API descubren estas actividades como datos. */
export const LETTER_ACTIVITY_IDS = ['letras', 'escribir', 'mi-nombre', 'lee-y-elige', 'completa-palabra'] as const;
export const LETTER_READING_ROUNDS = 5;

export const ACTIVITY_IDS = [
  'lista-compras',
  'parejas',
  'rutina',
  'caminata',
  'terapia',
  'estafa',
  'mensaje',
  'foto-familiar',
  'medicinas',
  'agenda',
  'agua',
  'plato',
  ...LETTER_ACTIVITY_IDS,
] as const;
export type ActivityId = (typeof ACTIVITY_IDS)[number];

export interface Activity {
  id: ActivityId;
  island: IslandId;
  title: string;
  /** Una línea: qué se hace. */
  short: string;
  /** Lo que dice tu personaje al empezar (en las tareas de WhatsApp, antes de salir contigo). */
  intro: string;
  minutes: number;
  /** Energía Azul al completarla (para su esfera y para el saldo). */
  energy: number;
  /** Cuántas veces al día suma energía; después se puede seguir practicando sin sumar. */
  dailyCap: number;
  /** Formas cotidianas de pedir esta actividad por voz. */
  voicePhrases?: readonly string[];
}

export const ACTIVITIES: readonly Activity[] = [
  {
    id: 'lista-compras',
    island: 'mente',
    title: 'Lista del mercado',
    short: 'Recuerda los productos y luego encuéntralos.',
    intro: 'Vamos al mercado. Mira bien la lista: después tendrás que recordarla sin verla.',
    minutes: 3,
    energy: 40,
    dailyCap: 2,
  },
  {
    id: 'parejas',
    island: 'mente',
    title: 'Encuentra las parejas',
    short: 'Voltea las tarjetas y junta las iguales.',
    intro: 'Toca dos tarjetas. Si son iguales, se quedan a la vista. ¡Sin apuro!',
    minutes: 4,
    energy: 40,
    dailyCap: 2,
  },
  {
    id: 'rutina',
    voicePhrases: ['hacer ejercicio', 'hacer ejercicios', 'quiero ejercicio', 'ejercitarme', 'rutina suave'],
    island: 'movimiento',
    title: 'Rutina suave',
    short: 'Ejercicios suaves de brazos y cuerpo, a tu ritmo.',
    intro: 'Busca una silla firme sin ruedas. Primero te muestro; tú decides cuándo comenzar.',
    minutes: 12,
    energy: 60,
    dailyCap: 2,
  },
  {
    id: 'caminata',
    voicePhrases: ['quiero caminar', 'salir a caminar', 'dar un paseo', 'caminata'],
    island: 'movimiento',
    title: 'Caminata',
    short: 'Camina 10 minutos en tu casa o afuera.',
    intro: 'Camina a un paso cómodo, con zapatos cerrados. Yo te llevo el tiempo.',
    minutes: 10,
    energy: 50,
    dailyCap: 2,
  },
  {
    id: 'terapia',
    voicePhrases: ['mi prueba fisica', 'prueba fisica', 'mi letra', 'cual es mi letra', 'prueba de equilibrio', 'evaluarme'],
    island: 'movimiento',
    title: 'Mi prueba física',
    short: 'Tres pruebas cortas para encontrar tu letra.',
    intro: 'Vamos a buscar tu letra con tres pruebas cortas. Hazlas con alguien a tu lado.',
    minutes: 10,
    energy: 40,
    dailyCap: 1,
  },
  {
    id: 'estafa',
    island: 'digital',
    title: '¿Es una estafa?',
    short: 'Aprende a reconocer mensajes falsos.',
    intro: 'Te mostraré mensajes que llegan al celular. Tú dime si son de confianza o una estafa.',
    minutes: 4,
    energy: 40,
    dailyCap: 2,
  },
  {
    id: 'mensaje',
    island: 'digital',
    title: 'Envía un mensaje',
    short: 'Envía un mensaje de verdad por WhatsApp, con tu personaje.',
    intro: '¡Vamos! Salgamos de MundoAzul y te guío en WhatsApp.',
    minutes: 3,
    energy: 40,
    dailyCap: 2,
  },
  {
    id: 'foto-familiar',
    island: 'digital',
    title: 'Una foto para tu familia',
    short: 'Envía una foto por WhatsApp, con tu personaje.',
    intro: '¡Vamos! Salgamos de MundoAzul y te guío para enviar tu foto por WhatsApp.',
    minutes: 5,
    energy: 50,
    dailyCap: 1,
  },
  {
    id: 'medicinas',
    island: 'tiempo',
    title: 'Mis medicinas',
    short: 'Confirma que tomaste tu medicamento.',
    intro: 'Anota tus medicinas y su hora. Cada vez que tomes una, me avisas aquí.',
    minutes: 1,
    energy: 30,
    dailyCap: 4,
  },
  {
    id: 'agenda',
    island: 'tiempo',
    title: 'Mi agenda',
    short: 'Anota tus citas, cumpleaños y fechas importantes.',
    intro: 'Anota tus citas y fechas importantes. Yo te las recuerdo con tiempo.',
    minutes: 3,
    energy: 30,
    dailyCap: 1,
  },
  {
    id: 'agua',
    island: 'vida',
    title: 'Meta de agua',
    short: 'Toma tus 8 vasos de agua del día.',
    intro: 'Cada vez que tomes un vaso de agua, tócalo aquí. La meta son 8 vasos.',
    minutes: 1,
    energy: 40,
    dailyCap: 1,
  },
  {
    id: 'plato',
    island: 'vida',
    title: 'Plato saludable',
    short: 'Elige los alimentos que te hacen bien.',
    intro: 'Armemos un almuerzo que te haga bien. Elige lo que pondrías en tu plato.',
    minutes: 3,
    energy: 40,
    dailyCap: 2,
  },
  {
    id: 'letras',
    island: 'conocimiento',
    title: 'Aprender letras',
    short: 'Una letra nueva con sus sílabas, palabras y frases.',
    intro: 'Vamos con tu letra de hoy. Escucha, toca y lee conmigo, a tu ritmo.',
    minutes: 5,
    energy: 50,
    dailyCap: 2,
    voicePhrases: ['aprender a leer', 'quiero aprender a leer', 'aprender las letras', 'leer y escribir', 'mis letras'],
  },
  {
    id: 'escribir',
    island: 'conocimiento',
    title: 'Escribir con el dedo',
    short: 'Traza con el dedo las letras que ya aprendiste.',
    intro: 'Sigue cada letra con tu dedo, despacio. Empieza en el punto.',
    minutes: 4,
    energy: 40,
    dailyCap: 2,
    voicePhrases: ['aprender a escribir', 'quiero escribir', 'escribir letras', 'practicar letras'],
  },
  {
    id: 'mi-nombre',
    island: 'conocimiento',
    title: 'Mi nombre',
    short: 'Escribe tu nombre letra por letra y fírmalo.',
    intro: 'Vamos a escribir tu nombre, letra por letra.',
    minutes: 3,
    energy: 40,
    dailyCap: 1,
    voicePhrases: ['escribir mi nombre', 'mi firma', 'aprender a firmar'],
  },
  {
    id: 'lee-y-elige',
    island: 'conocimiento',
    title: 'Lee y elige',
    short: 'Lee una palabra y elige el dibujo que le corresponde.',
    intro: 'Vamos a leer palabras. Mira la palabra en la pizarra y toca el dibujo que va con ella.',
    minutes: 3,
    energy: 40,
    dailyCap: 2,
    voicePhrases: ['quiero jugar a lee y elige', 'leer y elegir', 'leer palabras y elegir dibujos'],
  },
  {
    id: 'completa-palabra',
    island: 'conocimiento',
    title: 'Completa la palabra',
    short: 'Mira el dibujo y encuentra la letra que falta.',
    intro: 'Vamos a completar palabras. Mira el dibujo y toca la ficha con la letra que falta.',
    minutes: 3,
    energy: 40,
    dailyCap: 2,
    voicePhrases: ['completar palabras', 'quiero completar palabras', 'encontrar la letra que falta'],
  },
];

export const activityById = (id: string): Activity | undefined => ACTIVITIES.find((a) => a.id === id);
export const activitiesOf = (island: IslandId): Activity[] => ACTIVITIES.filter((a) => a.island === island);

/** Catálogo para gustos, objetivos y planes. Sus ids coinciden con las restricciones de la ficha. */
export type PracticeActivityId = Exclude<ActivityId, 'terapia' | (typeof LETTER_ACTIVITY_IDS)[number]>;
const ON_DEMAND_ACTIVITIES = new Set<ActivityId>(['terapia', ...LETTER_ACTIVITY_IDS]);
export const PRACTICE_ACTIVITY_IDS = ACTIVITY_IDS.filter((id): id is PracticeActivityId => !ON_DEMAND_ACTIVITIES.has(id));
export const PRACTICE_ACTIVITIES = ACTIVITIES.filter((a): a is Activity & { id: PracticeActivityId } => !ON_DEMAND_ACTIVITIES.has(a.id));

/** Islas con actividades publicadas. */
export const ACTIVE_ISLANDS: readonly IslandId[] = ['movimiento', 'mente', 'digital', 'tiempo', 'vida', 'conocimiento'];
