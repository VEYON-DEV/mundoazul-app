export type JourneyFailureCode = 'invalid_input' | 'session_expired' | 'not_found' | 'conflict' |
  'operation_conflict' | 'rate_limit' | 'capacity' | 'stale_plan' | 'invalid_transition' | 'completed_steps';

export class JourneyFailure extends Error {
  constructor(readonly code: JourneyFailureCode) { super(code); }
}
