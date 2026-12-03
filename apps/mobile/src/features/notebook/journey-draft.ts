import { journeyChangeSchema, type JourneyChange, type NotebookNote, type PersonalGoal, type PersonalMilestone, type PracticeActivityId } from '@mundoazul/shared';
import { addDays } from './notebook-dates';

/*
 * Borradores de objetivos, pasos, avances, planes y notas mientras se escriben.
 * Viven solo en memoria del diálogo: sobreviven a un conflicto, un error o una
 * respuesta dudosa hasta que la persona los cierra. Cada uno se convierte en un
 * cambio del contrato, o dice con palabras simples qué falta corregir.
 */

export const LIMITS = { title: 160, description: 1200, progressNote: 1200, body: 6000, steps: 12, days: 7 } as const;

export interface StepDraft {
  title: string;
  activityId: PracticeActivityId | null;
}
export interface GoalDraft {
  title: string;
  description: string;
  priority: number;
  /** Solo al crear: los pasos de un objetivo que ya existe se añaden de a uno. */
  steps: StepDraft[];
}
export interface ProgressDraft {
  outcome: 'progress' | 'completed';
  note: string;
}
export interface PlanDraft {
  start: 'today' | 'tomorrow';
  days: number;
}
export interface NoteDraft {
  title: string;
  body: string;
}

export const emptyStep = (): StepDraft => ({ title: '', activityId: null });
export const newGoalDraft = (): GoalDraft => ({ title: '', description: '', priority: 2, steps: [emptyStep()] });
export const goalDraftOf = (g: PersonalGoal): GoalDraft => ({ title: g.title, description: g.description, priority: g.priority, steps: [] });
export const noteDraftOf = (n: NotebookNote | null): NoteDraft => ({ title: n?.title ?? '', body: n?.body ?? '' });

export type Read = { change: JourneyChange } | { problem: string };

// Los mismos signos invisibles que rechaza el contrato (los saltos de línea sí valen).
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/u;

function textProblem(value: string, max: number, missing: string | null): string | null {
  const t = value.trim();
  if (!t) return missing;
  if (t.length > max) return `Es muy largo: usa hasta ${max} letras.`;
  if (HIDDEN.test(t)) return 'Hay un signo que no puedo guardar. Bórralo y vuelve a escribir.';
  return null;
}

function checked(candidate: unknown): Read {
  const parsed = journeyChangeSchema.safeParse(candidate);
  return parsed.success ? { change: parsed.data } : { problem: 'Revisa lo que escribiste: algo no se puede guardar así.' };
}

/** Crear un objetivo con sus pasos, o cambiar título, descripción y prioridad de uno que ya está. */
export function goalChange(draft: GoalDraft, base: PersonalGoal | null): Read {
  const problem =
    textProblem(draft.title, LIMITS.title, 'Escribe qué quieres lograr.') ?? textProblem(draft.description, LIMITS.description, null);
  if (problem) return { problem };
  const fields = { title: draft.title.trim(), description: draft.description.trim(), priority: draft.priority };
  if (base) return checked({ type: 'edit_goal', goalId: base.id, ...fields });
  if (draft.steps.length < 1) return { problem: 'Añade al menos un paso.' };
  if (draft.steps.length > LIMITS.steps) return { problem: `Usa hasta ${LIMITS.steps} pasos.` };
  for (const [i, step] of draft.steps.entries()) {
    const p = textProblem(step.title, LIMITS.title, `Escribe el paso ${i + 1} o quítalo.`);
    if (p) return { problem: p.startsWith('Escribe el paso') ? p : `Paso ${i + 1}: ${p}` };
  }
  const milestones = draft.steps.map((s) => ({ title: s.title.trim(), activityId: s.activityId }));
  return checked({ type: 'create_goal', goal: { ...fields, milestones } });
}

/** Un paso nuevo, o el título corregido de uno que ya está (su actividad no cambia). */
export function stepChange(goal: PersonalGoal, draft: StepDraft, base: PersonalMilestone | null): Read {
  if (base) {
    const problem = textProblem(draft.title, LIMITS.title, 'Escribe cómo se llama el paso.');
    return problem ? { problem } : checked({ type: 'edit_milestone', milestoneId: base.id, title: draft.title.trim() });
  }
  if (goal.milestones.length >= LIMITS.steps) return { problem: `Este objetivo ya tiene ${LIMITS.steps} pasos.` };
  const problem = textProblem(draft.title, LIMITS.title, 'Escribe el paso nuevo.');
  if (problem) return { problem };
  return checked({ type: 'add_milestone', goalId: goal.id, milestone: { title: draft.title.trim(), activityId: draft.activityId } });
}

export function progressChange(milestoneId: string, draft: ProgressDraft): Read {
  const problem = textProblem(draft.note, LIMITS.progressNote, null);
  if (problem) return { problem };
  return checked({ type: 'record_progress', milestoneId, outcome: draft.outcome, note: draft.note.trim() });
}

export function planChange(draft: PlanDraft, today: string): Read {
  if (draft.days < 1 || draft.days > LIMITS.days) return { problem: `Elige entre 1 y ${LIMITS.days} días.` };
  return checked({ type: 'propose_plan', startDate: draft.start === 'today' ? today : addDays(today, 1), days: draft.days });
}

export function noteChange(draft: NoteDraft, base: NotebookNote | null): Read {
  const problem =
    textProblem(draft.title, LIMITS.title, 'Ponle un título a la nota.') ?? textProblem(draft.body, LIMITS.body, 'Escribe la nota.');
  if (problem) return { problem };
  return checked({ type: 'save_note', ...(base ? { noteId: base.id } : {}), title: draft.title.trim(), body: draft.body.trim() });
}
