import type { PersonalFact, PersonalFactKind, PersonalFactsSnapshot } from '@mundoazul/shared';
import { useRef, useState } from 'react';
import type { GestureResponderEvent, ViewInstance } from 'react-native';
import type { PersonalFactFeedback, PersonalFactsViewActions, PersonalFactsViewState } from '../../lib/personalization/facts-view';
import { draftFor, readDraft, type Draft } from './fact-draft';
import { focusOrigin, moveFocus } from './focus';

/*
 * Un solo diálogo a la vez: anotar o cambiar (escribir → revisar → anotar) o
 * quitar (confirmar). El borrador sigue en pantalla ante un conflicto, un error
 * o una respuesta dudosa; el recibo de «anotado» solo llega con la respuesta del
 * servidor. Mientras algo se guarda no se puede pedir otra escritura, y una
 * escritura dudosa solo se comprueba repitiendo la misma (`actions.retry`).
 */

export type FactDialog =
  | {
      mode: 'edit';
      kind: PersonalFactKind;
      /** El dato tal como estaba al abrir; null si es nuevo. */
      base: PersonalFact | null;
      draft: Draft;
      step: 'form' | 'review';
      problem: string | null;
      outcome: PersonalFactFeedback | null;
    }
  | { mode: 'remove'; base: PersonalFact; outcome: PersonalFactFeedback | null };

/** Si la acción se rompe en vez de responder, no se afirma nada sobre la ficha. */
const BROKEN: PersonalFactFeedback = { status: 'error', message: 'Algo falló. Revisa tu ficha antes de intentarlo otra vez.' };

/** La versión vigente de un dato en la ficha, si sigue ahí. */
export const currentOf = (snapshot: PersonalFactsSnapshot | null, id: string): PersonalFact | undefined =>
  snapshot?.facts.find((f) => f.id === id);

export function useFactDialog(state: PersonalFactsViewState, actions: PersonalFactsViewActions) {
  const [dialog, setDialog] = useState<FactDialog | null>(null);
  const [receipt, setReceipt] = useState<PersonalFactFeedback | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const origin = useRef<unknown>(null);
  const receiptRef = useRef<ViewInstance>(null);

  const blocked = busy || state.pending;
  /** Anotar, cambiar o quitar: solo con la ficha lista, sin nada guardándose ni nada dudoso. */
  const canWrite = state.phase === 'ready' && !blocked && !state.uncertain;

  const focusReceipt = () => setTimeout(() => moveFocus(receiptRef.current), 60);

  const open = (next: FactDialog, e?: GestureResponderEvent) => {
    if (!canWrite) return;
    origin.current = focusOrigin(e);
    setReceipt(null);
    setDialog(next);
  };

  const settle = (feedback: PersonalFactFeedback, inDialog: boolean) => {
    if (inDialog && feedback.status !== 'saved') {
      setDialog((d) => d && (d.mode === 'edit' ? { ...d, step: 'review', outcome: feedback } : { ...d, outcome: feedback }));
      return;
    }
    setDialog(null);
    setReceipt(feedback);
    focusReceipt();
  };

  const run = async (op: () => Promise<PersonalFactFeedback>, inDialog: boolean) => {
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

  const editDialog = (change: (d: Extract<FactDialog, { mode: 'edit' }>) => FactDialog) =>
    setDialog((d) => (d?.mode === 'edit' ? change(d) : d));

  return {
    dialog,
    receipt,
    receiptRef,
    busy,
    blocked,
    canWrite,
    openAdd: (kind: PersonalFactKind, e?: GestureResponderEvent) =>
      open({ mode: 'edit', kind, base: null, draft: draftFor(kind), step: 'form', problem: null, outcome: null }, e),
    openEdit: (fact: PersonalFact, e?: GestureResponderEvent) =>
      open({ mode: 'edit', kind: fact.kind, base: fact, draft: draftFor(fact.kind, fact), step: 'form', problem: null, outcome: null }, e),
    openRemove: (fact: PersonalFact, e?: GestureResponderEvent) => open({ mode: 'remove', base: fact, outcome: null }, e),
    /** Desde Cambiar: pasa a quitar ese mismo dato, sin abrir otro diálogo encima. */
    toRemove: () => setDialog((d) => (d?.mode === 'edit' && d.base ? { mode: 'remove', base: d.base, outcome: null } : d)),
    setDraft: (draft: Draft) => editDialog((d) => ({ ...d, draft, problem: null })),
    /** Pasa a revisar solo si el borrador se puede anotar; si no, dice qué falta. */
    review: () =>
      editDialog((d) => {
        const read = readDraft(d.draft);
        return 'problem' in read ? { ...d, problem: read.problem } : { ...d, step: 'review', problem: null, outcome: null };
      }),
    backToForm: () => editDialog((d) => ({ ...d, step: 'form', outcome: null })),
    confirm: () => {
      const d = dialog;
      if (!d) return;
      if (d.mode === 'remove') {
        void run(() => actions.remove(d.base.id), true);
        return;
      }
      const read = readDraft(d.draft);
      if ('problem' in read) {
        setDialog({ ...d, step: 'form', problem: read.problem });
        return;
      }
      // Si el dato desapareció de la ficha mientras tanto, se anota como nuevo (el diálogo lo avisa).
      const target = d.base ? currentOf(state.snapshot, d.base.id) : undefined;
      void run(() => actions.save(read.fact, target?.id), true);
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

export type FactDialogController = ReturnType<typeof useFactDialog>;
