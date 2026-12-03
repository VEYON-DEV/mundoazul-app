import type { JourneyChange, JourneySnapshot, MilestoneHistory,NotebookPage, TodayResponse } from '@mundoazul/shared';
import type { PersonalFactsViewActions, PersonalFactsViewState } from './facts-view';

/** Read/command boundary. The UI never invents receipts, revisions or completion evidence. */
export interface JourneyViewState {
  phase: 'loading' | 'ready' | 'unavailable' | 'error';
  snapshot: JourneySnapshot | null;
  pending: boolean;
  uncertain: boolean;
  message: string | null;
}
export interface JourneyFeedback { status: 'saved' | 'conflict' | 'unknown' | 'error'; message: string }
export interface JourneyViewActions {
  change(change: JourneyChange): Promise<JourneyFeedback>;
  reload(): Promise<void>;
  retry(): Promise<JourneyFeedback>;
  history?(milestoneId:string,before?:string,signal?:AbortSignal):Promise<MilestoneHistory>;
}
export interface PersonalNotebookProps {
  state: JourneyViewState;
  actions: JourneyViewActions;
  facts: { state: PersonalFactsViewState; actions: PersonalFactsViewActions };
  page: NotebookPage;
  onPage(page: NotebookPage): void;
  /** Optional focus from a validated agent request; rendered is reported only after the visible layout. */
  focus?:{alias:string;step?:number};
  onRendered?(view:{page:NotebookPage;focusAlias?:string;step?:number;revision:number}):void;
  onBack(): void;
  /** Existing agenda projection; no second reminders store in the notebook. */
  today?: { phase:'loading'|'ready'|'error'; snapshot:TodayResponse|null };
  /** Starting a planned practice can fail independently of notebook writes. */
  launch?:{pending:boolean;message:string|null};
  /** Published catalog activity, selected by the person. Opening it is not completion. */
  onActivity(activityId: string, planItemId?: string): void;
}
