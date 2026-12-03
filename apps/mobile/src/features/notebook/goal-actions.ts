import type { MilestoneEntry, PersonalGoal, PersonalGoalState } from '@mundoazul/shared';
import type { IconName } from '../../ui/icons';
import { ENTRY_KIND, OUTCOME } from './journey-catalog';
import type { Ask } from './use-journey-dialog';

/*
 * Los cambios de estado que se ofrecen para un objetivo (los mismos que admite
 * el servidor) y las preguntas de sí o no antes de cada cambio sin formulario.
 */

interface Move {
  to: PersonalGoalState;
  label: string;
  icon: IconName;
  title: string;
  text: string;
  yes: string;
}

const START: Move = { to: 'active', label: 'Empezar', icon: 'objetivos', title: '¿Empiezo este objetivo?', text: 'Quedará en marcha y lo tendré en cuenta para tu plan.', yes: 'Sí, empezar' };
const RESUME: Move = { ...START, label: 'Retomar', title: '¿Retomo este objetivo?', yes: 'Sí, retomar' };
const REOPEN: Move = { ...START, label: 'Volver a ponerlo en marcha', title: '¿Lo pongo en marcha otra vez?', yes: 'Sí, ponerlo en marcha' };
const DONE: Move = { to: 'completed', label: 'Lo cumplí', icon: 'check', title: '¿Lo marco como cumplido?', text: 'Lo decides tú, aunque falten pasos. Puedes ponerlo en marcha otra vez cuando quieras.', yes: 'Sí, lo cumplí' };
const PAUSE: Move = { to: 'paused', label: 'Pausar', icon: 'latencia', title: '¿Pauso este objetivo?', text: 'No entrará en tus planes hasta que lo retomes. Lo anotado no se pierde.', yes: 'Sí, pausar' };
const SHELVE: Move = { to: 'archived', label: 'Guardar aparte', icon: 'cuaderno', title: '¿Lo guardo aparte?', text: 'No se borra: deja de estar entre tus objetivos y puedes recuperarlo cuando quieras.', yes: 'Sí, guardarlo aparte' };
const DRAFT: Move = { to: 'draft', label: 'Recuperar sin empezar', icon: 'hitos', title: '¿Lo recupero sin empezarlo?', text: 'Volverá a tus objetivos por empezar.', yes: 'Sí, recuperarlo' };

/** Lo que admite el servidor desde cada estado, en el orden en que se muestra. */
export const MOVES: Record<PersonalGoalState, readonly Move[]> = {
  draft: [START, SHELVE],
  active: [DONE, PAUSE, SHELVE],
  paused: [RESUME, DONE, SHELVE],
  completed: [REOPEN, SHELVE],
  archived: [REOPEN, DRAFT],
};

export const moveAsk = (goal: PersonalGoal, m: Move): Ask => ({
  change: { type: 'set_goal_state', goalId: goal.id, state: m.to },
  kicker: 'OBJETIVO',
  title: m.title,
  subject: goal.title,
  text: m.text,
  yes: m.yes,
  no: 'No, dejarlo así',
  icon: m.icon,
});

export const deleteGoalAsk = (goal: PersonalGoal): Ask => ({
  change: { type: 'delete_goal', goalId: goal.id },
  kicker: 'OBJETIVO',
  title: '¿Borro este objetivo?',
  subject: goal.title,
  text: 'Se borran también sus pasos y lo anotado en ellos. No se puede deshacer. Si solo quieres sacarlo de la vista, elige Guardar aparte.',
  yes: 'Sí, borrarlo',
  no: 'No, dejarlo',
  icon: 'borrar',
  danger: true,
});

export const retractAsk = (entry: MilestoneEntry, step: string): Ask => ({
  change: { type: 'retract_entry', entryId: entry.id },
  kicker: `PASO: ${step}`,
  title: '¿Retiro este avance?',
  subject: `${OUTCOME[entry.outcome]} · ${ENTRY_KIND[entry.kind].label}${entry.note ? `: ${entry.note}` : ''}`,
  text: entry.note
    ? 'Ya no contará para el paso y se borra el comentario que escribiste. Solo queda a la vista que hubo un avance retirado.'
    : 'Ya no contará para el paso. Queda a la vista que hubo un avance retirado.',
  yes: 'Sí, retirarlo',
  no: 'No, dejarlo',
  icon: 'deshacer',
  danger: true,
});
