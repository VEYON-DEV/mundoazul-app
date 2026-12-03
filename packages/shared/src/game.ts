import { z } from 'zod';
import { LETTER_LESSON_IDS, type LetterLessonId } from './letters.js';
import type { IslandId, SphereState } from './islands.js';
import { ACTIVITY_IDS, ACTIVE_ISLANDS, activitiesOf, type ActivityId } from './activities.js';

/*
 * Reglas del juego (documento del proyecto, secciones 9, 13, 16-21 y 23):
 * actividades de cada isla, Esferas de Poder, Energía Azul,
 * desafíos del día, misiones semanales, grandes logros, evaluación inicial,
 * ruta personalizada, tienda y recordatorios progresivos. App y API usan
 * exactamente las mismas reglas.
 *
 * Energía Azul: la única moneda que ve la persona. Lo ganado en cada isla hace
 * crecer su esfera y nunca se descuenta (`energy`); el saldo que se muestra y se
 * gasta en la tienda (`credits`) suma además los bonos y resta lo comprado.
 */

/* ---------- Fechas en Lima (UTC−5, sin horario de verano) ---------- */

const LIMA_OFFSET_MS = 5 * 3_600_000;

/** Fecha de hoy en Lima, "AAAA-MM-DD". */
export function limaDate(now = new Date()): string {
  return new Date(now.getTime() - LIMA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Instante de una fecha y hora de Lima ("AAAA-MM-DD", "HH:MM"). */
export function limaInstant(date: string, time = '09:00'): Date {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), h, m) + LIMA_OFFSET_MS);
}

/** Lunes de la semana de una fecha "AAAA-MM-DD" (las misiones van de lunes a domingo). */
export function weekStart(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7; // lunes = 0
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

/** Suma días a una fecha "AAAA-MM-DD". */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* ---------- Esferas de Poder ---------- */

/** Energía que lleva una esfera de 0 % a 100 % (maestra). Unas 6-8 semanas de uso constante. */
export const SPHERE_FULL = 2000;

export interface Sphere {
  energy: number;
  percent: number;
  state: SphereState;
}

export function sphereOf(energy: number): Sphere {
  const percent = Math.min(100, Math.floor((Math.max(0, energy) * 100) / SPHERE_FULL));
  const state: SphereState =
    energy <= 0 ? 'dormida' : percent >= 100 ? 'maestra' : percent >= 60 ? 'avanzada' : percent >= 25 ? 'fortalecida' : 'activa';
  return { energy, percent, state };
}

export const SPHERE_NAME: Record<IslandId, string> = {
  ciudad: 'Esfera del Hogar',
  movimiento: 'Esfera del Movimiento',
  mente: 'Esfera de la Mente',
  digital: 'Esfera Digital',
  tiempo: 'Esfera del Tiempo',
  vida: 'Esfera del Bienestar',
  vinculos: 'Esfera de los Vínculos',
  conocimiento: 'Esfera de las Letras',
  autonomia: 'Esfera de la Autonomía',
};

/* ---------- Actividades ---------- */

export * from './activities.js';

/** Bono de Energía Azul (saldo) por completar todos los desafíos del día. */
export const DAILY_BONUS = 50;

export const completeActivitySchema = z.object({
  /** Optional immutable start receipt for an activity chosen from a personal plan. */
  executionId: z.uuid().optional(),
  /** 0..100, qué tan bien le fue (para personalizar la dificultad después). */
  score: z.number().min(0).max(100).optional(),
  /** Datos de la actividad (vasos de agua, minutos caminados…). Nunca datos sensibles. */
  data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});
export type CompleteActivityInput = z.infer<typeof completeActivitySchema>;

/* ---------- Desafíos del día ---------- */

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface LettersChallengeContext {
  /** Cualquier actividad de Letras en los 14 días previos. */
  practicedRecently: boolean;
  /** Lecciones completadas antes de hoy. */
  lessons: readonly LetterLessonId[];
}

/**
 * Cuatro desafíos breves de islas distintas, con prioridad para la ruta personalizada.
 * Si la persona tiene medicinas anotadas, uno puede ser confirmar su medicamento.
 * Con la misma ruta y recordatorios, el mismo día siempre da la misma lista.
 * El historial de Letras para esta lista se corta al inicio del día.
 */
export function dailyChallenges(seed: string, date: string, route: readonly IslandId[], hasMedicines: boolean,
  letters?: LettersChallengeContext): ActivityId[] {
  const rand = (n: number, salt: string) => hash(`${seed}:${date}:${salt}`) % n;
  const includeLetters = route.includes('conocimiento') || letters?.practicedRecently;
  const preferred = [...new Set(route.filter((i) => ACTIVE_ISLANDS.includes(i)))];
  if (includeLetters && !preferred.slice(0, 4).includes('conocimiento')) preferred.splice(3, 0, 'conocimiento');
  const rest = ACTIVE_ISLANDS.filter((i) => i !== 'conocimiento' && !preferred.includes(i));
  const shuffled = [...rest].sort((a, b) => hash(`${seed}:${date}:${a}`) - hash(`${seed}:${date}:${b}`));
  const islands = [...preferred, ...shuffled].slice(0, 4);
  return islands.map((island) => {
    if (island === 'conocimiento') {
      // La práctica de lectura cuenta como señal de interés. Hoy sigue con la lección o el trazo.
      return LETTER_LESSON_IDS.every((id) => letters?.lessons.includes(id)) ? 'escribir' : 'letras';
    }
    if (island === 'tiempo') return hasMedicines ? 'medicinas' : 'agenda';
    // Mi prueba física es una prueba, no un desafío del día.
    const options = activitiesOf(island).filter((a) => a.id !== 'terapia' && (a.id !== 'foto-familiar' || rand(3, 'foto') === 0));
    return options[rand(options.length, island)]!.id;
  });
}

/* ---------- Misiones semanales y grandes logros ---------- */

export interface Goal {
  id: string;
  title: string;
  goal: string;
  island: IslandId;
  activities: readonly ActivityId[];
  /** "dias": días distintos con al menos una; "veces": cantidad total. */
  count: 'dias' | 'veces';
  target: number;
  credits: number;
}

const MOVE: ActivityId[] = ['rutina', 'caminata'];
const MIND: ActivityId[] = ['lista-compras', 'parejas'];
const DIGITAL: ActivityId[] = ['estafa', 'mensaje', 'foto-familiar'];

export const WEEKLY_MISSIONS: readonly Goal[] = [
  { id: 'semana-activa', title: 'Semana Activa', goal: 'Haz actividad física 5 días esta semana.', island: 'movimiento', activities: MOVE, count: 'dias', target: 5, credits: 150 },
  { id: 'estoy-conectado', title: 'Estoy conectado', goal: 'Practica 3 veces en la Ciudad Digital.', island: 'digital', activities: DIGITAL, count: 'veces', target: 3, credits: 120 },
  { id: 'organizo-mi-salud', title: 'Organizo mi salud', goal: 'Confirma tus medicinas 5 días.', island: 'tiempo', activities: ['medicinas'], count: 'dias', target: 5, credits: 120 },
  { id: 'mente-despierta', title: 'Mente despierta', goal: 'Juega en el Bosque de la Mente 4 días.', island: 'mente', activities: MIND, count: 'dias', target: 4, credits: 120 },
  { id: 'bien-hidratado', title: 'Bien hidratado', goal: 'Cumple tu meta de agua 5 días.', island: 'vida', activities: ['agua'], count: 'dias', target: 5, credits: 100 },
];

export const ACHIEVEMENTS: readonly Goal[] = [
  { id: 'siempre-en-movimiento', title: 'Siempre en Movimiento', goal: 'Mantén actividad física durante 30 días.', island: 'movimiento', activities: MOVE, count: 'dias', target: 30, credits: 500 },
  { id: 'mente-activa', title: 'Mente Activa', goal: 'Completa 30 juegos de memoria y atención.', island: 'mente', activities: MIND, count: 'veces', target: 30, credits: 500 },
  { id: 'maestro-digital', title: 'Maestro Digital', goal: 'Completa 20 prácticas en la Ciudad Digital.', island: 'digital', activities: DIGITAL, count: 'veces', target: 20, credits: 500 },
  { id: 'mi-salud-en-orden', title: 'Mi salud en orden', goal: 'Confirma tus medicinas durante 30 días.', island: 'tiempo', activities: ['medicinas'], count: 'dias', target: 30, credits: 500 },
  { id: 'yo-puedo', title: 'Yo Puedo', goal: 'Completa 60 desafíos en total.', island: 'ciudad', activities: [...ACTIVITY_IDS], count: 'veces', target: 60, credits: 800 },
];

/** Avance de una meta a partir de los registros {actividad, fecha}. */
export function goalProgress(goal: Goal, log: readonly { activityId: string; date: string }[]): number {
  const hits = log.filter((l) => (goal.activities as readonly string[]).includes(l.activityId));
  const value = goal.count === 'dias' ? new Set(hits.map((h) => h.date)).size : hits.length;
  return Math.min(goal.target, value);
}

/* ---------- Evaluación inicial y ruta personalizada ---------- */

export const ANSWERS = {
  solo: 'Sí, sin ayuda',
  ayuda: 'Con un poco de ayuda',
  aun: 'Todavía no',
} as const;
export type Answer = keyof typeof ANSWERS;

export interface Question {
  id: string;
  /** Área de la evaluación (documento, sección 20). */
  area: string;
  island: IslandId;
  text: string;
}

export const QUESTIONS: readonly Question[] = [
  { id: 'videollamada', area: 'Alfabetización digital', island: 'digital', text: '¿Puedes hacer una videollamada por WhatsApp?' },
  { id: 'fraude', area: 'Alfabetización digital', island: 'digital', text: '¿Sabes reconocer un mensaje falso que te pide dinero o claves?' },
  { id: 'leer-receta', area: 'Alfabetización funcional', island: 'conocimiento', text: '¿Puedes leer el nombre y la dosis en la caja de un medicamento?' },
  { id: 'caminar', area: 'Movilidad', island: 'movimiento', text: '¿Puedes caminar 10 minutos seguidos?' },
  { id: 'silla', area: 'Movilidad', island: 'movimiento', text: '¿Te levantas de una silla sin apoyarte en los brazos?' },
  { id: 'compras', area: 'Autonomía', island: 'autonomia', text: '¿Haces tus compras y preparas tus comidas?' },
  { id: 'alimentacion', area: 'Alimentación', island: 'vida', text: '¿Tomas agua varias veces al día y comes frutas o verduras?' },
  { id: 'recordar', area: 'Cognición', island: 'mente', text: '¿Recuerdas con facilidad lo que tienes que comprar o hacer?' },
  { id: 'citas', area: 'Organización personal', island: 'tiempo', text: '¿Llevas la cuenta de tus citas médicas y tus medicinas?' },
  { id: 'familia', area: 'Participación social', island: 'vinculos', text: '¿Conversas con tu familia o tus amigos varias veces por semana?' },
];

export const INTERESTS = {
  musica: 'Música',
  baile: 'Baile',
  jardineria: 'Plantas y jardín',
  cocina: 'Cocina',
  lectura: 'Lectura',
  futbol: 'Fútbol',
  novelas: 'Novelas y películas',
  viajes: 'Viajes',
  mascotas: 'Mascotas',
  manualidades: 'Manualidades y tejido',
  fe: 'Fe y comunidad',
  juegos: 'Juegos de mesa',
} as const;

export const MUSIC = {
  criolla: 'Música criolla',
  salsa: 'Salsa',
  cumbia: 'Cumbia',
  huayno: 'Huayno',
  boleros: 'Boleros',
  baladas: 'Baladas',
  rock: 'Rock',
  clasica: 'Clásica',
} as const;

export const GOALS = {
  moverme: { label: 'Moverme más', island: 'movimiento' },
  celular: { label: 'Usar mejor el celular', island: 'digital' },
  citas: { label: 'No olvidar citas ni medicinas', island: 'tiempo' },
  comer: { label: 'Comer y dormir mejor', island: 'vida' },
  memoria: { label: 'Ejercitar la memoria', island: 'mente' },
  familia: { label: 'Estar más en contacto con mi familia', island: 'vinculos' },
  solo: { label: 'Hacer mis cosas por mi cuenta', island: 'autonomia' },
  leer: { label: 'Leer mejor recetas, precios y letreros', island: 'conocimiento' },
} as const satisfies Record<string, { label: string; island: IslandId }>;

type Keys<T> = [keyof T & string, ...(keyof T & string)[]];
const keys = <T extends object>(o: T) => Object.keys(o) as Keys<T>;

export const assessmentSchema = z.object({
  answers: z.record(z.string(), z.enum(keys(ANSWERS))).refine(value=>Object.keys(value).every(id=>QUESTIONS.some(q=>q.id===id))),
  interests: z.array(z.enum(keys(INTERESTS))).max(12).default([]),
  music: z.array(z.enum(keys(MUSIC))).max(8).default([]),
  goals: z.array(z.enum(keys(GOALS))).max(8).default([]),
  operationId: z.uuid().optional(),
});
export type Assessment = z.infer<typeof assessmentSchema>;

/**
 * Ruta personalizada (sección 21): primero las áreas con más necesidad, sumando
 * lo que la persona dijo que quiere lograr. Devuelve todas las islas ordenadas.
 */
export function personalRoute(a: Pick<Assessment, 'answers' | 'goals'>): IslandId[] {
  const need = new Map<IslandId, number>();
  for (const q of QUESTIONS) {
    const answer = a.answers[q.id];
    const points = answer === 'aun' ? 2 : answer === 'ayuda' ? 1 : 0;
    need.set(q.island, (need.get(q.island) ?? 0) + points);
  }
  for (const g of a.goals) need.set(GOALS[g].island, (need.get(GOALS[g].island) ?? 0) + 1.5);
  return [...need.entries()].filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).map(([island]) => island);
}

/* ---------- Tienda (sección 13: progreso, estatus y elección, nada infantil) ---------- */

export const SHOP = {
  macetas: { name: 'Macetas con flores', price: 80, about: 'Flores de colores en la puerta de tu casa.' },
  farol: { name: 'Farol del jardín', price: 100, about: 'Ilumina tu casa por la noche.' },
  banca: { name: 'Banca de madera', price: 120, about: 'Para descansar frente a tu casa.' },
  'arbol-palta': { name: 'Árbol de paltas', price: 150, about: 'Crece junto a tu casa y da sombra.' },
  huerto: { name: 'Biohuerto', price: 200, about: 'Tus propias verduras y hierbas.' },
  bicicleta: { name: 'Bicicleta', price: 250, about: 'Lista para pasear por tu ciudad.' },
  perro: { name: 'Perro', price: 300, about: 'Un compañero que te espera en casa.' },
  gato: { name: 'Gato', price: 300, about: 'Toma sol en tu puerta.' },
  fuente: { name: 'Fuente de agua', price: 400, about: 'El adorno más elegante de tu jardín.' },
} as const satisfies Record<string, { name: string; price: number; about: string }>;
export type ShopItemId = keyof typeof SHOP;
export const SHOP_IDS = Object.keys(SHOP) as ShopItemId[];

/* ---------- Agenda y recordatorios progresivos (Torre del Tiempo) ---------- */

export const REMINDER_KINDS = { medicina: 'Medicina', cita: 'Cita', fecha: 'Fecha especial' } as const;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

export const reminderInputSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('medicina'),
    title: z.string().trim().min(1).max(60),
    /** Horas del día en que la toma, "HH:MM". */
    times: z.array(z.string().regex(HHMM)).min(1).max(6),
    notes: z.string().trim().max(120).optional(),
  }),
  z.object({
    kind: z.literal('cita'),
    title: z.string().trim().min(1).max(60),
    date: z.string().regex(YMD),
    time: z.string().regex(HHMM).optional(),
    /** Qué llevar (DNI, análisis, lista de medicinas). */
    notes: z.string().trim().max(160).optional(),
  }),
  z.object({
    kind: z.literal('fecha'),
    /** Cumpleaños o aniversario: "Cumpleaños de Rosa". Se repite cada año. */
    title: z.string().trim().min(1).max(60),
    date: z.string().regex(YMD),
    notes: z.string().trim().max(120).optional(),
  }),
]);
export type ReminderInput = z.infer<typeof reminderInputSchema>;
export type Reminder = ReminderInput & { id: string };

function minutesUntil(date: string, time: string | undefined, now: Date): number {
  return Math.round((limaInstant(date, time).getTime() - now.getTime()) / 60_000);
}

/**
 * Avisos de tu personaje (sección 10.7): una cita se anuncia 3 días antes, el
 * día anterior y 2 horas antes; los cumpleaños y aniversarios, el mismo día.
 */
export function reminderNotices(reminders: readonly Reminder[], now = new Date()): string[] {
  const today = limaDate(now);
  const out: string[] = [];
  for (const r of reminders) {
    if (r.kind === 'cita') {
      const days = Math.round((Date.parse(`${r.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
      const mins = minutesUntil(r.date, r.time, now);
      if (days === 0 && mins >= 0 && mins <= 120) out.push(`Tu cita "${r.title}" comienza en ${mins <= 60 ? 'menos de una hora' : 'dos horas'}.`);
      else if (days === 0 && mins > 120) out.push(`Hoy tienes tu cita "${r.title}"${r.time ? ` a las ${r.time}` : ''}.`);
      else if (days === 1) out.push(`Mañana tienes tu cita "${r.title}".${r.notes ? ` No olvides llevar: ${r.notes}.` : ' ¿Quieres revisar lo que debes llevar?'}`);
      else if (days === 3) out.push(`Dentro de tres días tienes tu cita "${r.title}".`);
    } else if (r.kind === 'fecha' && r.date.slice(5) === today.slice(5)) {
      out.push(`Hoy es ${r.title.charAt(0).toLowerCase()}${r.title.slice(1)}. ¿Quieres llamar o enviar un mensaje?`);
    }
  }
  return out;
}

/** Próxima vez que cae una fecha anual (cumpleaños, aniversario) desde hoy, "AAAA-MM-DD". */
export function nextYearly(date: string, today = limaDate()): string {
  const thisYear = `${today.slice(0, 4)}-${date.slice(5)}`;
  return thisYear >= today ? thisYear : `${Number(today.slice(0, 4)) + 1}-${date.slice(5)}`;
}

/**
 * Cuándo avisa tu personaje (en la app y en el celular) y qué dice, para una
 * cita o fecha especial: 3 días antes, 1 día antes y 2 horas antes de la cita;
 * el mismo día para cumpleaños y aniversarios.
 */
export function reminderSchedule(r: Reminder, today = limaDate()): { label: string; at: Date; text: string }[] {
  const at = (label: string, when: Date) => {
    const text = reminderNotices([r], when)[0];
    return text ? [{ label, at: when, text }] : [];
  };
  if (r.kind === 'cita') {
    const before = r.time ? Number(r.time.slice(0, 2)) * 60 + Number(r.time.slice(3, 5)) - 120 : -1;
    const hhmm = `${String(Math.floor(before / 60)).padStart(2, '0')}:${String(before % 60).padStart(2, '0')}`;
    return [
      ...at('3 días antes', limaInstant(addDays(r.date, -3), '09:00')),
      ...at('1 día antes', limaInstant(addDays(r.date, -1), '09:00')),
      ...(before >= 0 ? at('2 horas antes', limaInstant(r.date, hhmm)) : at('Ese día, temprano', limaInstant(r.date, '06:00'))),
    ];
  }
  if (r.kind === 'fecha') return at('Ese mismo día', limaInstant(nextYearly(r.date, today), '08:00'));
  return [];
}

/** Tomas de medicina de hoy con su hora, ordenadas. */
export function medicineDoses(reminders: readonly Reminder[]): { id: string; title: string; time: string }[] {
  return reminders
    .flatMap((r) => (r.kind === 'medicina' ? r.times.map((time) => ({ id: `${r.id}@${time}`, title: r.title, time })) : []))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/* ---------- Respuestas de la API ---------- */

export interface TodayResponse {
  date: string;
  challenges: { activityId: ActivityId; done: boolean }[];
  /** Ya cobró el bono por completar todos los desafíos de hoy. */
  bonus: boolean;
  /** Avisos de citas y fechas especiales para que tu personaje los diga. */
  notices: string[];
  /** Tomas de medicina de hoy y si ya las confirmó. */
  doses: { id: string; title: string; time: string; taken: boolean }[];
  needsAssessment: boolean;
  /** Contadores del día (por ejemplo, "agua": vasos tomados hoy). */
  counters: Record<string, number>;
}

/** Contadores del día que guarda el servidor (vasos de agua, minutos caminados). */
export const DAY_COUNTERS = ['agua', 'caminata-min'] as const;
export type DayCounter = (typeof DAY_COUNTERS)[number];
export const dayCounterSchema = z.object({ value: z.number().int().min(0).max(1000) });

export interface ProgressResponse {
  energy: number;
  credits: number;
  /** Días seguidos con al menos una actividad (contando hoy o ayer). */
  streak: number;
  spheres: Record<IslandId, Sphere>;
  route: IslandId[];
  missions: (Goal & { progress: number; done: boolean })[];
  achievements: (Goal & { progress: number; done: boolean })[];
  owned: ShopItemId[];
  /** Cuántas veces hizo cada actividad hoy. */
  todayCounts: Partial<Record<ActivityId, number>>;
  /** Actividades que completó al menos una vez (cualquier día). */
  doneOnce: ActivityId[];
  /** Lecciones completadas, en el orden del currículo. */
  lessons: LetterLessonId[];
}

export interface CompleteResponse {
  island: IslandId;
  energy: number;
  credits: number;
  /** Bono por terminar los desafíos del día o una misión. */
  bonusCredits: number;
  bonusReason: string | null;
  before: Sphere;
  after: Sphere;
  /** false cuando ya llegó al máximo del día para esa actividad. */
  counted: boolean;
}
