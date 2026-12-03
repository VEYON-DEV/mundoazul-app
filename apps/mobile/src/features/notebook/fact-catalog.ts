import {
  PRACTICE_ACTIVITIES,
  personalFactSummary,
  type PracticeActivityId,
  type PersonalFact,
  type PersonalFactKind,
  type PersonalFactValue,
} from '@mundoazul/shared';
import type { IconName } from '../../ui/icons';
import { ACTIVITY_ICON } from '../juego/activity-icons';
import type { Option } from './choice-controls';
import { whenText } from './notebook-dates';

/*
 * Cómo se presenta cada tipo de dato de la ficha: su ícono, su nombre, cómo se
 * lee y de dónde vino. Todo es una declaración de la persona: aquí no hay
 * diagnósticos ni puntajes, y alias o identificadores nunca son texto visible.
 */

export type ValueOf<K extends PersonalFactKind> = Extract<PersonalFactValue, { kind: K }>['value'];
export type ReportedKind = 'allergy' | 'condition_reported' | 'medication_reported';
export type Mobility = ValueOf<'mobility'>;
export type Channel = ValueOf<'communication_preference'>;

interface KindCopy {
  title: string;
  /** Botón para anotar uno nuevo. */
  add: string;
  /** Lo que se lee cuando no hay nada: nunca «no tienes», solo «no me contaste». */
  empty: string;
  icon: IconName;
  /** Varias entradas (una alergia es distinta de otra) o una sola. */
  many: boolean;
}

export const KINDS: Record<PersonalFactKind, KindCopy> = {
  allergy: { title: 'Alergias', add: 'Anotar una alergia', empty: 'Todavía no me contaste de alergias.', icon: 'alergias', many: true },
  condition_reported: { title: 'Salud', add: 'Anotar otro dato de salud', empty: 'Todavía no me contaste otros datos de salud.', icon: 'ficha', many: true },
  medication_reported: { title: 'Medicinas', add: 'Anotar una medicina', empty: 'Todavía no me contaste de medicinas.', icon: 'corazon', many: true },
  mobility: { title: 'Cómo me muevo', add: 'Elegir cómo moverme', empty: 'Todavía no lo elegiste.', icon: 'movimiento', many: false },
  available_minutes: { title: 'Mi tiempo', add: 'Elegir mi tiempo', empty: 'Todavía no lo elegiste.', icon: 'reloj', many: false },
  preferred_activities: { title: 'Lo que me gusta', add: 'Elegir actividades', empty: 'Todavía no las elegiste.', icon: 'mundo', many: false },
  communication_preference: { title: 'Cómo conversamos', add: 'Elegir cómo conversar', empty: 'Todavía no lo elegiste.', icon: 'conversaciones', many: false },
};

export interface FactGroup {
  id: string;
  title: string;
  icon: IconName;
  /** Leyenda fija del grupo. */
  note: string | null;
  kinds: readonly PersonalFactKind[];
}

export const GROUPS: readonly FactGroup[] = [
  { id: 'salud', title: 'Mi salud, contada por mí', icon: 'ficha', note: 'Lo que tú me contaste. No es un diagnóstico.', kinds: ['allergy', 'condition_reported', 'medication_reported'] },
  { id: 'practica', title: 'Cómo me gusta practicar', icon: 'miniyo', note: null, kinds: ['mobility', 'available_minutes', 'preferred_activities', 'communication_preference'] },
];

/** Las preguntas del editor para lo que se escribe. */
export const REPORTED_FIELDS: Record<ReportedKind, { name: string; note: string }> = {
  allergy: { name: '¿A qué tienes alergia?', note: 'Algo más (si quieres)' },
  condition_reported: { name: '¿Qué quieres anotar de tu salud?', note: 'Algo más (si quieres)' },
  medication_reported: { name: '¿Qué medicina quieres anotar?', note: 'Algo más (si quieres)' },
};

export const isReported = (kind: PersonalFactKind): kind is ReportedKind =>
  kind === 'allergy' || kind === 'condition_reported' || kind === 'medication_reported';


// `satisfies Record<…>` obliga a tener un ícono (y por lo tanto una opción) por cada valor del contrato.
const MOBILITY_ICON = { seated_upper_body: 'cuerpo', walking: 'zapatilla', avoid_exercise: 'casa' } as const satisfies Record<Mobility, IconName>;
const CHANNEL_ICON = { voice: 'voz', text: 'lista', both: 'conversaciones' } as const satisfies Record<Channel, IconName>;

export const MOBILITY_OPTIONS: readonly Option<Mobility>[] = (Object.keys(MOBILITY_ICON) as Mobility[]).map((value) => ({
  value,
  icon: MOBILITY_ICON[value],
  label: personalFactSummary({ kind: 'mobility', value }),
}));

export const CHANNEL_OPTIONS: readonly Option<Channel>[] = (Object.keys(CHANNEL_ICON) as Channel[]).map((value) => ({
  value,
  icon: CHANNEL_ICON[value],
  label: personalFactSummary({ kind: 'communication_preference', value }),
}));

/** Las actividades reales del catálogo, con su nombre visible (nunca su id). */
export const ACTIVITY_OPTIONS: readonly Option<PracticeActivityId>[] = PRACTICE_ACTIVITIES.map((a) => ({ value: a.id, label: a.title, icon: ACTIVITY_ICON[a.id] }));

/** «a», «a y b», «a, b y c». */
export function joinEs(items: readonly string[]): string {
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** Cómo se lee un dato en la hoja: lo principal y, si hay, la nota. */
export function factText(fact: PersonalFactValue): { main: string; note: string | null } {
  if (isReported(fact.kind)) {
    const value = (fact as Extract<PersonalFactValue, { kind: ReportedKind }>).value;
    return { main: value.name, note: value.note ?? null };
  }
  if (fact.kind === 'preferred_activities') {
    const titles = ACTIVITY_OPTIONS.filter((o) => fact.value.includes(o.value)).map((o) => o.label);
    return { main: titles.length ? joinEs(titles) : 'Sin actividades elegidas', note: null };
  }
  return { main: personalFactSummary(fact), note: null };
}

/** El dato en una sola frase (para nombres accesibles y la revisión antes de anotar). */
export function factSentence(fact: PersonalFactValue): string {
  const { main, note } = factText(fact);
  return note ? `${main}. ${note}` : main;
}

/** De dónde vino un dato: «Lo escribiste tú · hoy, 10:12» o «Lo anotaste hablando · ayer, 9:30». */
export function originText(fact: PersonalFact, now = new Date()): string {
  return `${fact.source.kind === 'manual' ? 'Lo escribiste tú' : 'Lo anotaste hablando'} · ${whenText(fact.confirmedAt, now)}`;
}
