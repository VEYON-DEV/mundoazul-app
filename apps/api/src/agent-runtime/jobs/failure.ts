export class AgentJobFailure extends Error {
  constructor(readonly code: 'incomplete_source' | 'oversize_source' | 'stale_scope' | 'invalid_output', readonly retryable: boolean) { super(code); }
}
