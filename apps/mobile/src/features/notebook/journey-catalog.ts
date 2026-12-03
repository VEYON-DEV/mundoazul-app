import {
  activityById,
  type ActivityId,
  type JourneySnapshot,
  type MilestoneEntry,
  type PersonalGoal,
  type PersonalGoalState,
  type PersonalMilestone,
  type PersonalPlan,
  type PersonalPlanItem,
} from '@mundoazul/shared';
import type { IconName } from '../../ui/icons';
import { ACTIVITY_ICON } from '../juego/activity-icons';

/*
 * Cómo se leen los objetivos, sus pasos, los avances y el plan en el cuaderno.
 * Cada avance dice de dónde vino: lo registró una actividad, lo contó la persona
 * o se observó en la pantalla. Alias e identificadores nunca son texto visible.
 */

/** De qué se habla en los avisos de Hoy, Objetivos y Notas. */
export const JOURNEY_NOUN = 'tu cuaderno';

export const GOAL_STATE: Record<PersonalGoalState, { chip: string; group: string; icon: IconName }> = {
  active: { chip: 'En marcha', group: 'En marcha', icon: 'objetivos' },
  draft: { chip: 'Por empezar', group: 'Por empezar', icon: 'hitos' },
  paused: { chip: 'En pausa', group: 'En pausa', icon: 'latencia' },
  completed: { chip: 'Cumplido', group: 'Cumplidos', icon: 'check' },
  archived: { chip: 'Guardado aparte', group: 'Guardados aparte', icon: 'cuaderno' },
};
/** Orden de los grupos en la página de objetivos. */
export const GOAL_ORDER: readonly PersonalGoalState[] = ['active', 'draft', 'paused', 'completed', 'archived'];

/** 1 es lo más importante; 2 es lo que se elige si no se dice nada. */
export const PRIORITY: Record<number, string> = { 1: 'Lo más importante', 2: 'Importante', 3: 'Puede esperar' };
export const PRIORITIES = [1, 2, 3] as const;

export const MILESTONE_STATE: Record<PersonalMilestone['state'], string> = {
  pending: 'Por hacer',
  in_progress: 'En camino',
  completed: 'Cumplido',
};

/** De dónde vino un avance. Abrir una actividad o mirar la pantalla no es lo mismo que contarlo. */
export const ENTRY_KIND: Record<MilestoneEntry['kind'], { label: string; icon: IconName }> = {
  activity_record: { label: 'Lo registró la actividad', icon: 'mundo' },
  self_report: { label: 'Lo contaste tú', icon: 'mano' },
  screen_observation: { label: 'Se vio en la pantalla', icon: 'ojo' },
};
export const OUTCOME: Record<MilestoneEntry['outcome'], string> = { progress: 'Avance', completed: 'Paso cumplido' };

export const ITEM_STATE: Record<PersonalPlanItem['state'], string> = {
  pending: 'Por hacer',
  completed: 'Hecha',
  unavailable: 'No disponible',
};
export const MODE: Record<PersonalPlanItem['mode'], string | null> = { standard: null, seated_upper_body: 'Sentado, con los brazos' };

/** La actividad publicada en el catálogo, con su nombre e ícono; null si ya no existe. */
export function activityOf(id: string | null): { id: ActivityId; title: string; icon: IconName; minutes: number } | null {
  const a = id ? activityById(id) : undefined;
  return a ? { id: a.id, title: a.title, icon: ACTIVITY_ICON[a.id], minutes: a.minutes } : null;
}

/** Pasos cumplidos según el servidor (que cuenta todo lo anotado, también lo que no llega). */
export function stepsDone(goal: PersonalGoal): number {
  return goal.milestones.filter((m) => m.state === 'completed').length;
}

/** El objetivo y el paso al que apunta una tarea del plan, si siguen en el cuaderno. */
export function targetOf(snapshot: JourneySnapshot, item: PersonalPlanItem): { goal: PersonalGoal | null; milestone: PersonalMilestone | null } {
  const goal = snapshot.goals.find((g) => g.id === item.goalId) ?? null;
  const milestone = goal?.milestones.find((m) => m.id === item.milestoneId) ?? null;
  return { goal, milestone };
}

/** Las tareas de un plan agrupadas por día, en orden. */
export function itemsByDay(plan: PersonalPlan): { date: string; items: PersonalPlanItem[] }[] {
  const days = new Map<string, PersonalPlanItem[]>();
  for (const item of [...plan.items].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)) {
    days.set(item.date, [...(days.get(item.date) ?? []), item]);
  }
  return [...days.entries()].map(([date, items]) => ({ date, items }));
}

/** Avisos que ya quedaron guardados en planes viejos, con su versión corta de ahora. */
const SHORTER: Record<string, string> = {
  'Los pasos que haces fuera de MundoAzul se registran como avances declarados; esta práctica no los completa.': 'Lo que haces fuera de la app, anótalo en Objetivos.',
};
/** Los avisos de un plan como se leen hoy (sin repetir). */
export const planWarnings = (plan: PersonalPlan): string[] => [...new Set(plan.warnings.map((w) => SHORTER[w] ?? w))];

/** El plan más nuevo en cada estado que se muestra en Hoy. */
export function plansOf(snapshot: JourneySnapshot) {
  const newest = (state: PersonalPlan['state']) =>
    snapshot.plans.filter((p) => p.state === state).sort((a, b) => b.version - a.version)[0] ?? null;
  return { active: newest('active'), proposed: newest('draft'), stale: newest('stale') };
}

/** «1 paso», «3 pasos». */
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
