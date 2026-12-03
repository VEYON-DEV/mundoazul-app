import { useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { JourneyViewState, PersonalNotebookProps } from '../../lib/personalization/journey-view';
import { useVoiceCommands } from '../../lib/voice';
import { FactDialog } from './FactDialog';
import { factsNotice, FactsPage } from './FactsPage';
import { GoalsPage } from './GoalsPage';
import { JourneyDialog } from './JourneyDialog';
import { NotebookFrame } from './NotebookFrame';
import { NotebookHeader } from './NotebookHeader';
import { NotebookFocusProvider, useNotebookFocus } from './notebook-focus';
import { NotesPage } from './NotesPage';
import { saveNotice } from './sheet-states';
import { TodayPage } from './TodayPage';
import { useFactDialog } from './use-fact-dialog';
import { useJourneyDialog, type JourneyDialogController } from './use-journey-dialog';

/*
 * Mi cuaderno: una sola hoja enfocada con cuatro páginas (Hoy, Mi ficha,
 * Objetivos y Notas). La página la elige quien lo monta (`page`/`onPage`): así
 * un enlace o el asistente pueden abrir una página sin que el cuaderno lo
 * recuerde por su cuenta. Un solo diálogo a la vez para todo el cuaderno, y
 * los borradores siguen vivos aunque se cambie de página. Lo que pide el
 * asistente (`focus`/`onRendered`) se señala en la hoja y se confirma solo
 * cuando de verdad se ve (notebook-focus).
 * No guarda nada en el celular ni llama a nadie: todo pasa por las acciones.
 */

export function PersonalNotebook({ state, actions, facts, today, launch, page, onPage, focus, onRendered, onBack, onActivity }: PersonalNotebookProps) {
  const reduce = useReducedMotion();
  const fc = useFactDialog(facts.state, facts.actions);
  const jc = useJourneyDialog(state, actions);
  const onFacts = page === 'facts';
  const reload = actions.reload;
  const dialogOpen = fc.dialog !== null || jc.dialog !== null;
  useVoiceCommands([{
    phrases: ['volver', 'atras'],
    label: 'Volver',
    accepts: (text) => text === 'volver' || text === 'atras',
    run: onBack,
  }], !dialogOpen);
  const scroll = useRef<ScrollViewInstance>(null);
  // La revisión que se confirma es la de los datos que muestra esta página.
  const shown = onFacts ? facts.state : state;
  const focusPort = useNotebookFocus({
    page,
    focus,
    onRendered,
    ready: shown.phase === 'ready' && shown.snapshot !== null,
    revision: shown.snapshot?.revision ?? null,
    dialogOpen,
    scroll,
  });
  // Mientras una tarea del plan pide su inicio no se abre ninguna otra actividad.
  const open = (activityId: string, planItemId?: string) => {
    if (!launch?.pending) onActivity(activityId, planItemId);
  };

  let body;
  switch (page) {
    case 'facts':
      body = <FactsPage state={facts.state} c={fc} reload={facts.actions.reload} onBack={onBack} assessments={state.snapshot?.assessments ?? null} />;
      break;
    case 'goals':
      body = <GoalsPage state={state} c={jc} reload={reload} onBack={onBack} onActivity={open} history={actions.history} launching={Boolean(launch?.pending)} />;
      break;
    case 'notes':
      body = <NotesPage state={state} c={jc} reload={reload} onBack={onBack} />;
      break;
    default:
      body = <TodayPage state={state} today={today} launch={launch} c={jc} reload={reload} onBack={onBack} onActivity={open} onPage={onPage} />;
  }

  return (
    <NotebookFocusProvider port={focusPort}>
      <NotebookFrame
        header={<NotebookHeader page={page} onPage={onPage} onBack={onBack} />}
        notice={onFacts ? factsNotice(facts.state, fc) : journeyNotice(state, jc)}
        dialogOpen={dialogOpen}
        onBack={onBack}
        scrollKey={page}
        scrollRef={scroll}
        topSignal={onFacts ? (fc.receipt ?? (facts.state.uncertain || null)) : (jc.receipt ?? (state.uncertain || null))}
      >
        {body}
      </NotebookFrame>
      <FactDialog c={fc} state={facts.state} reduce={reduce} />
      <JourneyDialog c={jc} state={state} reduce={reduce} />
    </NotebookFocusProvider>
  );
}

/** El aviso de guardado de objetivos, planes y notas, o null. */
const journeyNotice = (state: JourneyViewState, c: JourneyDialogController) =>
  saveNotice({ ...state, receipt: c.receipt, receiptRef: c.receiptRef, busy: c.busy, onRetry: c.retry, onDismiss: c.dismissReceipt });
