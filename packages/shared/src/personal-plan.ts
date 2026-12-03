import { activityById, type PracticeActivityId } from './activities.js';
import { addDays } from './game.js';
import type { PersonalFactValue } from './personal-facts.js';
import type { PersonalGoal, PersonalPlanItem } from './personal-journey.js';

type Goal = Pick<PersonalGoal, 'id' | 'priority' | 'state'> & {
  milestones: readonly Pick<PersonalGoal['milestones'][number], 'id' | 'activityId' | 'state'>[];
};
export type PlannedActivity = Omit<PersonalPlanItem, 'id' | 'state'>;
export interface PersonalPlanDraft { items: PlannedActivity[]; warnings: string[] }

/** Published activity durations and declared preferences only; no clinical text or model-generated prescriptions. */
export function buildPersonalPlan(input: { facts: readonly PersonalFactValue[]; goals: readonly Goal[];
  startDate: string; days: number }): PersonalPlanDraft {
  const time = input.facts.find(f => f.kind === 'available_minutes');
  const mobility = input.facts.find(f => f.kind === 'mobility');
  const preferred = input.facts.find(f => f.kind === 'preferred_activities');
  const minutes = time?.kind === 'available_minutes' ? time.value : 15;
  const movement = mobility?.kind === 'mobility' ? mobility.value : null;
  const warnings: string[] = [];
  if (!time) warnings.push('Usé 15 minutos como punto de partida; puedes ajustar el tiempo en Mi ficha.');
  const permitted = (id: PracticeActivityId) => {
    const activity = activityById(id)!;
    if (activity.minutes > minutes) return false;
    if (id === 'caminata') return movement === 'walking';
    if (id === 'rutina') return movement === 'walking' || movement === 'seated_upper_body';
    return true;
  };
  const active = [...input.goals].filter(g => g.state === 'active').sort((a,b) => a.priority-b.priority || a.id.localeCompare(b.id));
  const choices: { activityId: PracticeActivityId; goalId: string | null; milestoneId: string | null }[] = [];
  for (const goal of active) for (const step of goal.milestones) {
    if (step.state === 'completed') continue;
    if (step.activityId && permitted(step.activityId)) choices.push({ activityId: step.activityId, goalId: goal.id, milestoneId: step.id });
    else if (!step.activityId && !warnings.some(w => w.includes('fuera'))) warnings.push('Lo que haces fuera de la app, anótalo en Objetivos.');
    else if (step.activityId && !warnings.some(w => w.includes('dejaron'))) warnings.push('Se dejaron actividades sin programar porque no coinciden con el tiempo o la movilidad declarados.');
  }
  if (!choices.length) {
    const defaults: readonly PracticeActivityId[] = ['parejas','mensaje','agenda','lista-compras'];
    const selected = preferred?.kind === 'preferred_activities' && preferred.value.length ? preferred.value : defaults;
    for (const id of selected) if (permitted(id)) choices.push({ activityId: id, goalId: null, milestoneId: null });
  }
  const items: PlannedActivity[] = [];
  for (let offset=0;offset<input.days;offset++) {
    let remaining=minutes, position=0;
    const used = new Set<PracticeActivityId>();
    for (let index=0;index<choices.length;index++) {
      const choice=choices[(index+offset)%choices.length]!;
      const activity=activityById(choice.activityId)!;
      if (used.has(choice.activityId) || activity.minutes>remaining) continue;
      items.push({ ...choice, date:addDays(input.startDate,offset), order:position++, minutes:activity.minutes,
        mode:activity.id==='rutina' && movement==='seated_upper_body' ? 'seated_upper_body' : 'standard' });
      used.add(choice.activityId); remaining-=activity.minutes;
    }
  }
  if (!items.length) warnings.push('No hay actividades compatibles para este plan. Revisa tus objetivos y preferencias antes de activarlo.');
  return { items, warnings };
}
