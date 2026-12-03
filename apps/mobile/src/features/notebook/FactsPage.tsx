import type { AssessmentSubmission } from '@mundoazul/shared';
import type { PersonalFactsViewState } from '../../lib/personalization/facts-view';
import { AssessmentHistory } from './AssessmentHistory';
import { FactSections } from './FactSections';
import { FactsHero } from './FactsHero';
import { saveNotice, Stale, Unready } from './sheet-states';
import type { FactDialogController } from './use-fact-dialog';

/*
 * Mi ficha: lo que la persona contó, corto y a la vista, y al final lo que
 * respondió en su cuestionario (solo para leer). Lo más rápido es decírselo al
 * avatar. No guarda nada en el celular ni llama a nadie: todo pasa por las
 * acciones de la ficha.
 */

const NOUN = 'tu ficha';

export function FactsPage({ state, c, reload, onBack, assessments }: {
  state: PersonalFactsViewState;
  c: FactDialogController;
  reload: () => Promise<void>;
  onBack: () => void;
  /** Del resto del cuaderno; null mientras no se pudo leer. */
  assessments: readonly AssessmentSubmission[] | null;
}) {
  const snapshot = state.snapshot;
  if (!snapshot && state.phase !== 'ready') {
    return (
      <>
        <FactsHero intro={null} updated={null} />
        <Unready noun={NOUN} phase={state.phase} message={state.message} reload={reload} onBack={onBack} />
      </>
    );
  }
  const facts = snapshot?.facts ?? [];
  const now = new Date();
  return (
    <>
      <FactsHero intro="Dímelo y lo anoto. No es un diagnóstico." updated={null} />
      {/* `state.message` acompaña al estado (guardando, actualizado, conflicto…): solo se muestra donde explica algo vigente. */}
      <Stale noun={NOUN} phase={state.phase} message={state.message} reload={reload} />
      <FactSections facts={facts} canWrite={c.canWrite} onAdd={c.openAdd} onEdit={c.openEdit} />
      {assessments?.length ? <AssessmentHistory assessments={assessments} now={now} /> : null}
    </>
  );
}

/** El aviso de guardado de la ficha (su recibo, lo que se guarda o el cambio dudoso), o null. */
export const factsNotice = (state: PersonalFactsViewState, c: FactDialogController) =>
  saveNotice({ ...state, receipt: c.receipt, receiptRef: c.receiptRef, busy: c.busy, onRetry: c.retry, onDismiss: c.dismissReceipt });
