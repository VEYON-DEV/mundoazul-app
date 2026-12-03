import type { JourneyChange, JourneySnapshot, NotebookNote, PersonalGoal, PersonalMilestone } from '@mundoazul/shared';
import { useRef, useState } from 'react';
import type { GestureResponderEvent, ViewInstance } from 'react-native';
import type { JourneyFeedback, JourneyViewActions, JourneyViewState } from '../../lib/personalization/journey-view';
import type { IconName } from '../../ui/icons';
import { focusOrigin, moveFocus } from './focus';
import {
  emptyStep,
  goalChange,
  goalDraftOf,
  newGoalDraft,
  noteChange,
  noteDraftOf,
  planChange,
  progressChange,
  stepChange,
  type GoalDraft,
  type NoteDraft,
  type PlanDraft,
  type ProgressDraft,
  type Read,
  type StepDraft,
} from './journey-draft';
import { limaToday } from './notebook-dates';

/*
 * Un solo diálogo a la vez para objetivos, pasos, avances, planes y notas. El
 * borrador sigue en pantalla ante un conflicto, un error o una respuesta
 * dudosa; el recibo solo llega con la respuesta del servidor. Mientras algo se
 * guarda no se puede pedir otra escritura, y una escritura dudosa solo se
 * comprueba repitiendo la misma (`actions.retry`).
 */

/** Una pregunta de sí o no antes de un cambio que no lleva formulario (pausar, borrar, activar un plan…). */
export interface Ask {
  change: JourneyChange;
  /** «OBJETIVO», «NOTA», «PLAN», «AVANCE». */
  kicker: string;
  title: string;
  /** De qué se habla: el título del objetivo, de la nota o las fechas del plan. */
  subject: string;
  text: string;
  yes: string;
  no: string;
  icon: IconName;
  danger?: boolean;
}

interface Common {
  problem: string | null;
  outcome: JourneyFeedback | null;
}
export type JourneyDialog = Common &
  (
    | { kind: 'goal'; base: PersonalGoal | null; draft: GoalDraft; /** Paso cuya actividad se está eligiendo. */ picking: number | null }
    | { kind: 'step'; goal: PersonalGoal; /** El paso que se corrige; null: uno nuevo. */ base: PersonalMilestone | null; draft: StepDraft; picking: boolean }
    | { kind: 'progress'; goal: PersonalGoal; milestone: PersonalMilestone; draft: ProgressDraft }
    | { kind: 'plan'; draft: PlanDraft }
    | { kind: 'note'; base: NotebookNote | null; draft: NoteDraft }
    | { kind: 'confirm'; ask: Ask }
  );
export type DialogOf<K extends JourneyDialog['kind']> = Extract<JourneyDialog, { kind: K }>;

const fresh: Common = { problem: null, outcome: null };
/** Si la acción se rompe en vez de responder, no se afirma nada sobre el cuaderno. */
const BROKEN: JourneyFeedback = { status: 'error', message: 'Algo falló. Revisa tu cuaderno antes de intentarlo otra vez.' };

export const goalNow = (s: JourneySnapshot | null, id: string) => s?.goals.find((g) => g.id === id);
export const noteNow = (s: JourneySnapshot | null, id: string) => s?.notes.find((n) => n.id === id);
export const stepNow = (s: JourneySnapshot | null, goalId: string, id: string) => goalNow(s, goalId)?.milestones.find((m) => m.id === id);

/** El cambio que pide el diálogo, o lo que falta corregir. Una nota que ya no está se guarda como nueva. */
function readOf(d: JourneyDialog, snapshot: JourneySnapshot | null): Read {
  switch (d.kind) {
    case 'goal':
      if (d.base && !goalNow(snapshot, d.base.id)) return { problem: 'Este objetivo ya no está en tu cuaderno.' };
      return goalChange(d.draft, d.base);
    case 'step': {
      if (d.base && !stepNow(snapshot, d.goal.id, d.base.id)) return { problem: 'Este paso ya no está en tu cuaderno.' };
      return stepChange(goalNow(snapshot, d.goal.id) ?? d.goal, d.draft, d.base);
    }
    case 'progress':
      return progressChange(d.milestone.id, d.draft);
    case 'plan':
      return planChange(d.draft, limaToday());
    case 'note':
      return noteChange(d.draft, d.base && noteNow(snapshot, d.base.id) ? d.base : null);
    case 'confirm':
      return { change: d.ask.change };
  }
}

export function useJourneyDialog(state: JourneyViewState, actions: JourneyViewActions) {
  const [dialog, setDialog] = useState<JourneyDialog | null>(null);
  const [receipt, setReceipt] = useState<JourneyFeedback | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const origin = useRef<unknown>(null);
  const receiptRef = useRef<ViewInstance>(null);

  const blocked = busy || state.pending;
  /** Escribir solo con el cuaderno listo, sin nada guardándose ni nada dudoso. */
  const canWrite = state.phase === 'ready' && state.snapshot !== null && !blocked && !state.uncertain;

  const open = (next: JourneyDialog, e?: GestureResponderEvent) => {
    if (!canWrite || dialog) return;
    origin.current = focusOrigin(e);
    setReceipt(null);
    setDialog(next);
  };

  const settle = (feedback: JourneyFeedback, inDialog: boolean) => {
    if (inDialog && feedback.status !== 'saved') {
      setDialog((d) => d && { ...d, outcome: feedback });
      return;
    }
    setDialog(null);
    setReceipt(feedback);
    setTimeout(() => moveFocus(receiptRef.current), 60);
  };

  const run = async (op: () => Promise<JourneyFeedback>, inDialog: boolean) => {
    if (running.current || state.pending) return;
    running.current = true;
    setBusy(true);
    let feedback = BROKEN;
    try {
      feedback = await op();
    } catch {
      // `feedback` queda en BROKEN.
    }
    running.current = false;
    setBusy(false);
    settle(feedback, inDialog);
  };

  /** Cambia el diálogo abierto si es de ese tipo; borra el problema anterior. */
  const edit = <K extends JourneyDialog['kind']>(kind: K, change: (d: DialogOf<K>) => DialogOf<K>) =>
    setDialog((d) => (d?.kind === kind ? { ...change(d as DialogOf<K>), problem: null } : d));

  return {
    dialog,
    receipt,
    receiptRef,
    busy,
    blocked,
    canWrite,
    edit,
    newGoal: (e?: GestureResponderEvent) => open({ kind: 'goal', base: null, draft: newGoalDraft(), picking: null, ...fresh }, e),
    editGoal: (goal: PersonalGoal, e?: GestureResponderEvent) => open({ kind: 'goal', base: goal, draft: goalDraftOf(goal), picking: null, ...fresh }, e),
    addStep: (goal: PersonalGoal, e?: GestureResponderEvent) => open({ kind: 'step', goal, base: null, draft: emptyStep(), picking: false, ...fresh }, e),
    editStep: (goal: PersonalGoal, step: PersonalMilestone, e?: GestureResponderEvent) =>
      open({ kind: 'step', goal, base: step, draft: { title: step.title, activityId: step.activityId }, picking: false, ...fresh }, e),
    progress: (goal: PersonalGoal, milestone: PersonalMilestone, e?: GestureResponderEvent) =>
      open({ kind: 'progress', goal, milestone, draft: { outcome: 'progress', note: '' }, ...fresh }, e),
    proposePlan: (e?: GestureResponderEvent) => open({ kind: 'plan', draft: { start: 'today', days: 7 }, ...fresh }, e),
    note: (note: NotebookNote | null, e?: GestureResponderEvent) => open({ kind: 'note', base: note, draft: noteDraftOf(note), ...fresh }, e),
    ask: (ask: Ask, e?: GestureResponderEvent) => open({ kind: 'confirm', ask, ...fresh }, e),
    /** Guarda lo del diálogo si se puede; si no, dice qué falta. */
    submit: () => {
      if (!dialog || !canWrite) return;
      const read = readOf(dialog, state.snapshot);
      if ('problem' in read) {
        setDialog({ ...dialog, problem: read.problem });
        return;
      }
      void run(() => actions.change(read.change), true);
    },
    /** Repite la misma escritura dudosa, desde el diálogo o desde la hoja. */
    retry: () => void run(() => actions.retry(), dialog !== null),
    close: () => {
      if (running.current) return;
      setDialog(null);
      setTimeout(() => moveFocus(origin.current), 60);
    },
    dismissReceipt: () => setReceipt(null),
  };
}

export type JourneyDialogController = ReturnType<typeof useJourneyDialog>;
