import type { PersonalFactsSnapshot, PersonalFactValue } from '@mundoazul/shared';

/** UI contract. Ficha state is held in memory only; no unencrypted health cache or provider call. */
export interface PersonalFactsViewState {
  phase: 'loading' | 'ready' | 'unavailable' | 'error';
  snapshot: PersonalFactsSnapshot | null;
  pending: boolean;
  uncertain: boolean;
  message: string | null;
}
export interface PersonalFactFeedback { status: 'saved' | 'conflict' | 'unknown' | 'error'; message: string }
export interface PersonalFactsViewActions {
  save(fact: PersonalFactValue, factId?: string): Promise<PersonalFactFeedback>;
  remove(factId: string): Promise<PersonalFactFeedback>;
  reload(): Promise<void>;
  retry(): Promise<PersonalFactFeedback>;
}
export interface PersonalFactsViewProps {
  state: PersonalFactsViewState;
  actions: PersonalFactsViewActions;
  onBack(): void;
}
