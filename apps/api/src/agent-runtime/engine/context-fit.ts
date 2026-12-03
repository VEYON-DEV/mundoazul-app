import { contextTokenBudget, stepTokenEstimate, type ContextTokenPolicy } from './token-budget.js';
import { StepFailure, validateStep, type StepRequest } from './model.js';

export class ContextOverflow extends StepFailure {
  constructor(readonly request: StepRequest) { super('overflow'); }
}
/** Remove a whole source turn and its historical tool pairs together. Current exchanges remain required. */
export function fitContext(request: StepRequest, policy: ContextTokenPolicy): StepRequest {
  const budget = contextTokenBudget(policy, request.maxOutputTokens);
  if (!budget.valid) throw new ContextOverflow(request);
  let messages = [...request.messages]; let history = [...request.history ?? []];
  while (stepTokenEstimate({ ...request, messages, history }).total > budget.inputTokens) {
    const next = messages.findIndex((message, index) => index > 0 && message.role === 'user');
    if (next < 0) throw new ContextOverflow({ ...request, messages, history });
    messages = messages.slice(next);
    history = history.filter(group => group.afterMessage >= next).map(group => ({ ...group, afterMessage: group.afterMessage - next }));
  }
  const bounded = { ...request, messages, history }; validateStep(bounded, policy); return bounded;
}
