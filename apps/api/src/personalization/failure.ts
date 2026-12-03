export class PersonalizationFailure extends Error {
  constructor(readonly code: 'conflict' | 'already_declared' | 'operation_conflict' | 'not_found' | 'session_expired' | 'invalid_input' | 'fact_limit' | 'rate_limit') { super(code); }
}
