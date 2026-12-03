import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentOpsCheckpoint } from '@mundoazul/shared';
import { ApiError } from '../src/api/http';
import { opsApi } from '../src/api/ops';
import { repairAccess, repairFailure, retryReasonError, retryRequest } from '../src/features/conversations/memory-repair';

const checkpoint = (extra: Partial<AgentOpsCheckpoint> = {}): AgentOpsCheckpoint => ({
  revision: 2, summary: 's', through_cursor: 1, context_epoch: 1, pressure_target: 96_000, pressure_evidence: null,
  blocked_reason: 'checkpoint_job_not_running', updated_at: '2026-10-28T10:00:00.000Z', literal_entries: 2, pending_curator: 0, ...extra,
});

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const stubFetch = (respond: () => Promise<Response>) => {
  const fetch = vi.fn(respond);
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const failureOf = async (promise: Promise<unknown>) => promise.then(() => { throw new Error('se esperaba un fallo'); }, (error: unknown) => error);

afterEach(() => { vi.unstubAllGlobals(); });

describe('quién puede reintentar el resumen', () => {
  it('solo admin, con el resumen bloqueado y un objetivo de presión', () => {
    expect(repairAccess(checkpoint(), true)).toBe('offer');
    expect(repairAccess(checkpoint(), false)).toBe('admin_only');
    expect(repairAccess(checkpoint({ pressure_target: null }), true)).toBe('no_target');
    expect(repairAccess(checkpoint({ blocked_reason: null }), true)).toBeNull();
  });

  it('exige un motivo de 1 a 280 caracteres', () => {
    expect(retryReasonError('   ')).not.toBeNull();
    expect(retryReasonError('x'.repeat(281))).not.toBeNull();
    expect(retryReasonError('El resumen anterior quedó sin resultado')).toBeNull();
  });
});

describe('solicitud de reintento', () => {
  it('envía un solo POST con la revisión revisada, el motivo recortado y el costo reconocido', async () => {
    const fetch = stubFetch(async () => json(201, { id: 'job-1', alias: 'resumen-2', status: 'accepted' }));
    const accepted = await opsApi.retryMemory('u/ana', retryRequest(checkpoint({ revision: 7 }), '  Corte del servidor  '));
    expect(accepted).toEqual({ id: 'job-1', alias: 'resumen-2', status: 'accepted' });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/ops/contacts/u%2Fana/memory/retry');
    expect(init).toMatchObject({ method: 'POST', credentials: 'include', cache: 'no-store' });
    expect(JSON.parse(init.body as string)).toEqual({ expected_revision: 7, reason: 'Corte del servidor', acknowledge_cost: true });
  });

  it('un 409 no se reintenta y pide actualizar; la persona puede necesitar conversar o entrar otra vez', async () => {
    const fetch = stubFetch(async () => json(409, { code: 'conflict', message: 'El estado cambió. Actualiza y vuelve a intentarlo.' }));
    const error = await failureOf(opsApi.retryMemory('u-ana', retryRequest(checkpoint(), 'motivo')));
    expect(error).toBeInstanceOf(ApiError);
    expect(fetch).toHaveBeenCalledTimes(1);
    const failure = repairFailure(error);
    expect(failure).toMatchObject({ outcome: 'conflict', canRevise: false });
    expect(failure.text).toMatch(/Actualiza la memoria/);
    expect(failure.text).toMatch(/conversar o volver a entrar/);
  });

  it('sin respuesta clara no afirma nada: el trabajo pudo quedar en cola', async () => {
    const fetch = stubFetch(async () => { throw new TypeError('Failed to fetch'); });
    const lost = repairFailure(await failureOf(opsApi.retryMemory('u-ana', retryRequest(checkpoint(), 'motivo'))));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(lost).toMatchObject({ outcome: 'uncertain', canRevise: false });
    expect(lost.text).toMatch(/no duplicar un trabajo pagado/);
    expect(repairFailure(new ApiError(503, 'unavailable', 'x', 'unavailable')).outcome).toBe('uncertain');
    expect(repairFailure(new Error('respuesta ilegible')).outcome).toBe('uncertain');
  });

  it('un rechazo antes de encolar muestra el motivo del servidor', () => {
    const invalid = repairFailure(new ApiError(400, 'invalid', 'Revisa los datos de la solicitud.', 'invalid_configuration'));
    expect(invalid).toMatchObject({ outcome: 'rejected', canRevise: true, text: 'Revisa los datos de la solicitud.' });
    expect(repairFailure(new ApiError(403, 'forbidden', 'Sin acceso.', 'forbidden'))).toMatchObject({ outcome: 'rejected', canRevise: false });
  });
});
