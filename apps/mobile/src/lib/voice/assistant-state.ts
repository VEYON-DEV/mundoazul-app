export interface AssistantState {
  phase: 'hidden' | 'listening' | 'writing' | 'thinking' | 'answer' | 'error';
  heard: string;
  reply: string;
  activityId: string | null;
  finished: boolean;
}

export const ASSISTANT_HIDDEN: AssistantState = {
  phase: 'hidden', heard: '', reply: '', activityId: null, finished: false,
};
