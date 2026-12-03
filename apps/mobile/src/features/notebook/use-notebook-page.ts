import type { NotebookPage } from '@mundoazul/shared';
import { useIsFocused } from 'expo-router';
import { useRef } from 'react';
import type { PersonalNotebookProps } from '../../lib/personalization/journey-view';
import { useNotebookActivity } from '../../lib/personalization/use-notebook-activity';
import { useNotebookToday } from '../../lib/personalization/use-notebook-today';
import { useNotebookView } from '../../lib/personalization/use-notebook-view';
import { usePersonalFacts } from '../../lib/personalization/use-personal-facts';
import { usePersonalJourney } from '../../lib/personalization/use-personal-journey';

export function useNotebookPage({ page, onPage, onBack }: Pick<PersonalNotebookProps, 'page' | 'onPage' | 'onBack'>) {
  const focused = useIsFocused();
  const facts = usePersonalFacts();
  const journey = usePersonalJourney();
  const today = useNotebookToday();
  const activity = useNotebookActivity(`cuaderno:${page}`);
  const view = useNotebookView();
  const dropped = useRef<object | null>(null);
  const asked = focused && view.target && view.target !== dropped.current && view.target.page === page ? view.target : null;
  const leave = () => {
    if (view.target) dropped.current = view.target;
  };
  const notebook: PersonalNotebookProps = {
    state: journey.state,
    actions: journey.actions,
    facts: { state: facts.state, actions: facts.actions },
    today, page,
    onPage: (next: NotebookPage) => { leave(); onPage(next); },
    onBack: () => { leave(); onBack(); },
    focus: asked?.focusAlias ? { alias: asked.focusAlias, step: asked.step } : undefined,
    onRendered: asked ? view.onRendered : undefined,
    launch: { pending: activity.pending, message: activity.message },
    onActivity: activity.open,
  };
  return { ownerKey: `${facts.ownerKey}|${journey.ownerKey}`, notebook };
}
