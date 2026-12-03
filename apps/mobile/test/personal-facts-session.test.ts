import { describe, expect, it, vi } from 'vitest';
import { PersonalFactsSession, type PersonalFactsTransport } from '../src/lib/personalization/facts-session';

const identity = { userId: 'person-one', sessionId: 'session-one' };
const other = { userId: 'person-two', sessionId: 'session-two' };
const fact = { kind: 'allergy' as const, value: { name: 'Dato personal ficticio' } };
const empty = () => ({ revision: 0, updatedAt: null, facts: [] });
const saved = () => ({ revision: 1, updatedAt: '2026-10-29T07:00:00.000Z', facts: [{ ...fact,
  id: '12345678-1234-4234-8234-123456789abc', alias: 'alergia-1', revision: 1, confirmedAt: '2026-10-29T07:00:00.000Z',
  source: { kind: 'manual' }, authorization: 'explicit_request' }] });
function setup() {
  let index = 0;
  const transport = { read: vi.fn<PersonalFactsTransport['read']>().mockResolvedValue(empty()),
    write: vi.fn<PersonalFactsTransport['write']>().mockResolvedValue({ applied: true, snapshot: saved() }),
    operationId: () => `12345678-1234-4234-8234-${String(++index).padStart(12, '0')}`,
    status: (error: unknown) => typeof error === 'number' ? error : error && typeof error === 'object' && 'status' in error ? Number(error.status) : null,
    code: (error: unknown) => error && typeof error === 'object' && 'code' in error ? String(error.code) : null };
  const session = new PersonalFactsSession(transport); session.setIdentity(identity);
  return { session, transport };
}

describe('private ficha state and exact write authority', () => {
  it('explains a changed session without treating it as an edit conflict or reloading the old identity', async () => {
    const { session, transport } = setup(); await session.reload();
    transport.write.mockRejectedValueOnce({ status: 409, code: 'session_changed' });
    expect((await session.save(fact)).status).toBe('error');
    expect(session.snapshot()).toMatchObject({ phase: 'error', snapshot: null, uncertain: false, message: 'Tu sesión cambió. Vuelve a abrir tu ficha.' });
    expect(transport.read).toHaveBeenCalledTimes(1);
  });
  it('retains an unknown request for explicit retry and never creates a second write', async () => {
    const { session, transport } = setup(); await session.reload();
    transport.write.mockRejectedValueOnce(new Error('response lost after commit'));
    expect((await session.save(fact)).status).toBe('unknown');
    expect(session.snapshot()).toMatchObject({ pending: false, uncertain: true, snapshot: { revision: 0 } });
    expect((await session.save(fact)).status).toBe('error'); expect(transport.write).toHaveBeenCalledTimes(1);
    expect((await session.retry()).status).toBe('saved');
    expect(transport.write.mock.calls[0]?.slice(0, 3)).toEqual(transport.write.mock.calls[1]?.slice(0, 3));
    expect(session.snapshot()).toMatchObject({ uncertain: false, snapshot: { revision: 1 } });
  });
  it('refreshes a conflict and requires a new explicit save against the new revision', async () => {
    const { session, transport } = setup(); await session.reload();
    transport.write.mockRejectedValueOnce(409); transport.read.mockResolvedValueOnce(saved());
    expect((await session.save(fact)).status).toBe('conflict');
    expect(transport.write).toHaveBeenCalledTimes(1); expect(session.snapshot().snapshot?.revision).toBe(1);
    await session.save(fact, saved().facts[0]!.id);
    expect(transport.write.mock.calls[1]?.[2]).toMatchObject({ expectedRevision: 1 });
    expect(transport.write.mock.calls[1]?.[2].operationId).not.toBe(transport.write.mock.calls[0]?.[2].operationId);
  });
  it.each([404, { status: 409, code: 'session_changed' }])('preserves an unknown outcome when its retry is rejected with %j', async rejection => {
    const { session, transport } = setup(); await session.reload();
    transport.write.mockRejectedValueOnce(new Error('lost commit response')).mockRejectedValueOnce(rejection);
    expect((await session.save(fact)).status).toBe('unknown');
    expect((await session.retry()).status).toBe('unknown'); expect(session.snapshot().uncertain).toBe(true);
    expect((await session.retry()).status).toBe('saved');
    expect(transport.write.mock.calls.map(call => call[2].operationId)).toEqual(Array(3).fill(transport.write.mock.calls[0]?.[2].operationId));
  });
  it('blocks a double tap while preserving the first request', async () => {
    const { session, transport } = setup(); await session.reload();
    let finish!: (value: unknown) => void;
    transport.write.mockImplementationOnce(async () => new Promise(resolve => { finish = resolve; }));
    const first = session.save(fact);
    expect((await session.save(fact)).status).toBe('error'); expect(transport.write).toHaveBeenCalledTimes(1);
    finish({ applied: true, snapshot: saved() }); expect((await first).status).toBe('saved');
  });
  it('keeps a definitive capacity rejection separate from an unknown outcome, allowing another operation', async () => {
    const { session, transport } = setup(); await session.reload();
    transport.write.mockRejectedValueOnce(422);
    expect((await session.save(fact)).status).toBe('error'); expect(session.snapshot().uncertain).toBe(false);
    expect((await session.save(fact)).status).toBe('saved');
    expect(transport.write).toHaveBeenCalledTimes(2);
  });
  it('treats a known domain rate rejection as definitive, while a generic proxy429 stays unknown', async () => {
    const { session, transport } = setup(); await session.reload();
    transport.write.mockRejectedValueOnce({ status: 429, code: 'rate_limit' });
    expect((await session.save(fact)).status).toBe('error'); expect(session.snapshot().uncertain).toBe(false);
    transport.write.mockRejectedValueOnce(429);
    expect((await session.save(fact)).status).toBe('unknown'); expect(session.snapshot().uncertain).toBe(true);
    transport.write.mockRejectedValueOnce({ status: 429, code: 'rate_limit' });
    expect((await session.retry()).status).toBe('error'); expect(session.snapshot().uncertain).toBe(false);
    expect((await session.save(fact)).status).toBe('saved');
  });
  it('clears all personal state on identity change and ignores late old-person write responses', async () => {
    const { session, transport } = setup(); await session.reload();
    let finish!: (value: unknown) => void;
    transport.write.mockImplementationOnce(async () => new Promise(resolve => { finish = resolve; }));
    const pending = session.save(fact); session.setIdentity(other); await session.reload();
    finish({ applied: true, snapshot: saved() }); expect((await pending).status).toBe('error');
    expect(session.snapshot().snapshot?.facts).toEqual([]); expect(session.snapshot().uncertain).toBe(false);
    expect(transport.write.mock.calls[0]?.[0]).toEqual(identity);
  });
  it('ignores a late read belonging to the old person', async () => {
    const { session, transport } = setup(); let finish!: (value: unknown) => void;
    transport.read.mockImplementationOnce(async () => new Promise(resolve => { finish = resolve; }));
    const oldRead = session.reload(); session.setIdentity(other); await session.reload();
    finish(saved()); await oldRead; expect(session.snapshot().snapshot?.facts).toEqual([]);
  });
  it('never claims success on a malformed receipt and keeps disabled features unavailable', async () => {
    const { session, transport } = setup(); await session.reload();
    transport.write.mockResolvedValueOnce({ applied: true, snapshot: { revision: 1, facts: [] } });
    expect((await session.save(fact)).status).toBe('unknown'); expect(session.snapshot().uncertain).toBe(true);
    session.setIdentity(other); transport.read.mockRejectedValueOnce(404); await session.reload();
    expect(session.snapshot()).toMatchObject({ phase: 'unavailable', snapshot: null });
    expect((await session.save(fact)).status).toBe('error'); expect(transport.write).toHaveBeenCalledTimes(1);
  });
});
