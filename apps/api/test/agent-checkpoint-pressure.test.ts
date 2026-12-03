import assert from 'node:assert/strict';
import { test } from 'vitest';
import { checkpointPressure, CHECKPOINT_INPUT_THRESHOLD, type CheckpointPressureSnapshot, type CheckpointExchangeBoundary } from '../src/agent-runtime/memory/token-pressure.js';
import { stepTokenEstimate } from '../src/agent-runtime/engine/token-budget.js';
import { LanguageImage } from '../src/agent-runtime/engine/model.js';

const snapshot = (): CheckpointPressureSnapshot => ({ accountId: 'account', contextEpoch: 3, baseRevision: 2, fromCursor: 10,
  policy: { contextWindowTokens: 1_000_000, maxContextTokens: 147_456 },
  request: { instructions: '', messages: [], exchanges: [], tools: [], maxOutputTokens: 8192 },
  groups: Array.from({ length: 7 }, (_, index) => ({ throughCursor: 11 + index, complete: true, literalMessages: 2 })) });
function atTokens(total: number): CheckpointPressureSnapshot {
  const value = snapshot();
  // Empty instructions cost one token. Replacing them with this text changes only that contribution.
  return { ...value, request: { ...value.request, instructions: 'x'.repeat((total - stepTokenEstimate(value.request).total + 1) * 3 - 2) } };
}
void test('checkpoint pressure uses total input estimate below, at and above 128000; no count, bytes or idle shortcut', () => {
  for (const tokens of [CHECKPOINT_INPUT_THRESHOLD - 1, CHECKPOINT_INPUT_THRESHOLD, CHECKPOINT_INPUT_THRESHOLD + 1]) {
    const value = atTokens(tokens); const decision = checkpointPressure(value);
    assert.equal(decision.estimatedInputTokens, tokens);
    assert.equal(decision.status, tokens < CHECKPOINT_INPUT_THRESHOLD ? 'below_threshold' : 'pressure');
  }
  const value = snapshot();
  assert.equal(checkpointPressure({ ...value, request: { ...value.request, instructions: 'x'.repeat(6001) } }).status, 'below_threshold');
  assert.equal(checkpointPressure(value).status, 'below_threshold');
});
void test('checkpoint pressure uses shared full estimator for schemas, tool exchanges, events, images and envelope', () => {
  const value = atTokens(120_000);
  const request = { ...value.request, tools: [{ bytes: 12_000 }] as unknown as CheckpointPressureSnapshot['request']['tools'],
    messages: [{ role: 'user' as const, content: 'server event', image: new LanguageImage('image/jpeg', new Uint8Array(1)) }],
    exchanges: [{ call: { id: 'call', name: 'recordar' as const, input: { query: 'volcanes' } },
      result: { status: 'empty' as const, zona: 'America/Lima', facts: [] }, continuation: { provider: 'offline', model: 'fixture', inputBytes: 12_000 } }] };
  const decision = checkpointPressure({ ...value, request });
  assert.equal(decision.estimatedInputTokens, stepTokenEstimate(request).total);
  assert.equal(decision.status, 'pressure');
});
void test('checkpoint pressure preserves four complete recent groups, counts literal tail honestly and stops at incomplete pairs', () => {
  const value = atTokens(128_000); const decision = checkpointPressure(value);
  assert.equal(decision.literalEntries, 7); assert.equal(decision.literalMessages, 14);
  assert.equal(decision.status, 'pressure');
  assert.equal(decision.evidence.throughCursor, 13); assert.equal(decision.preservedEntries, 4);
  const groups = value.groups.map((group, index) => ({ ...group, complete: index !== 1 }));
  const blocked = checkpointPressure({ ...value, groups });
  assert.equal(blocked.status, 'pressure');
  assert.equal(blocked.evidence.throughCursor, 11);
  assert.equal(checkpointPressure({ ...value, groups: groups.map((g, i) => ({ ...g, complete: i !== 0 })) }).status, 'no_compactable_prefix');
});
void test('checkpoint pressure rejects undersized budget and unordered or stale boundary evidence', () => {
  const value = atTokens(128_000);
  for (const maxContextTokens of [32_768, 128_000, 136_191]) {
    assert.equal(checkpointPressure({ ...value, policy: { ...value.policy, maxContextTokens } }).status, 'budget_too_small');
  }
  assert.equal(checkpointPressure({ ...value, groups: value.groups.slice(0, 4) }).status, 'no_compactable_prefix');
  assert.throws(() => checkpointPressure({ ...value, groups: value.groups.toReversed() }), /Invalid checkpoint boundary/u);
});
void test('historical tool pairs share the input budget and protocol overhead before pressure admission', () => {
  const value = atTokens(127_999);
  const history = [{ afterMessage: 0, exchanges: [{ call: { id: 'history', name: 'recordar' as const, input: { query: 'volcanes' } },
    result: { status: 'empty' as const, facts: [] } }] }];
  const request = { ...value.request, history };
  const estimate = stepTokenEstimate(request);
  assert.ok(estimate.history > 40); assert.equal(estimate.total, 127_999 + estimate.history);
  assert.equal(checkpointPressure({ ...value, request }).status, 'pressure');
});
void test('event bursts preserve four recent voice exchanges and all intervening events; event-only contexts retain four groups', () => {
  const value = atTokens(128_000);
  const groups = Array.from({ length: 15 }, (_, i): CheckpointExchangeBoundary => ({ throughCursor: i + 11, complete: true, literalMessages: 1,
    origin: i < 5 ? 'voice' : i % 2 ? 'app_activity' : 'server_event' }));
  const decision = checkpointPressure({ ...value, groups }); assert.equal(decision.status, 'pressure');
  assert.equal(decision.evidence.throughCursor, 11); assert.equal(decision.preservedEntries, 14);
  const events = checkpointPressure({ ...value, groups: groups.map(group => ({ ...group, origin: 'server_event' as const })) });
  assert.equal(events.status, 'pressure'); assert.equal(events.evidence.throughCursor, 21); assert.equal(events.preservedEntries, 4);
  const oneVoice = checkpointPressure({ ...value, groups: groups.map((group, i) => ({ ...group, origin: i === 3 ? 'voice' as const : 'server_event' as const })) });
  assert.equal(oneVoice.status, 'pressure'); assert.equal(oneVoice.evidence.throughCursor, 13);
});
