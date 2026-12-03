import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/http';
import { meKey, sessionKey } from '../src/api/queries';
import { type AvatarDraft, useAvatarEditing } from '../src/features/avatar/use-avatar-editing';
import type { AvatarSaveResult } from '../src/lib/personalization/avatar-save';
import { probarHook } from './letters-hook-harness';

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock('expo-crypto', () => ({ randomUUID: () => '10000000-0000-4000-8000-000000000001' }));
vi.mock('../src/api/auth-client', () => ({ authClient: { getSession: vi.fn() } }));
vi.mock('../src/api/http', () => ({
  api,
  ApiError: class extends Error {
    constructor(readonly status: number, message: string, readonly code?: string) { super(message); }
  },
}));

const saved = { avatar: DEFAULT_AVATAR, avatarConfigVersion: 4, avatarRevision: 7 };
const proposal: AvatarDraft = {
  config: { ...DEFAULT_AVATAR, hatColor: '#123456', hand: 'baston' },
  baseRevision: 4,
  source: 'fotos',
  proposalId: '10000000-0000-4000-8000-000000000002',
};

async function abrirProbador(write: () => Promise<AvatarSaveResult>) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(sessionKey, { user: { id: 'persona' }, session: { id: 'sesion' } });
  client.setQueryData([...meKey, 'persona', 'sesion'], saved);
  let me = saved;
  api.mockImplementation(async (path: string) => {
    if (path === '/me') return me;
    const receipt = await write();
    me = { ...me, ...receipt };
    return receipt;
  });
  const celebrate = vi.fn();
  const hook = await probarHook(() => useAvatarEditing(true, celebrate), (node) => createElement(QueryClientProvider, { client }, node));
  return { ...hook, celebrate };
}

const writes = () => api.mock.calls.filter(([path]) => path === '/me/avatar').map(([, request]) => request.body);

let desmontar: (() => Promise<void>) | undefined;
afterEach(async () => {
  await desmontar?.();
  desmontar = undefined;
  api.mockReset();
  vi.unstubAllGlobals();
});

it('guarda la propuesta con su propia revisión y festeja una sola vez ante dos toques', async () => {
  const receipt = { avatar: proposal.config, avatarRevision: 8 };
  const response = Promise.withResolvers<typeof receipt>();
  const hook = await abrirProbador(() => response.promise);
  ({ desmontar } = hook);
  const finished = vi.fn();
  expect(hook.actual().draft?.baseRevision).toBe(7);
  await act(async () => {
    expect(hook.actual().saveDraft(proposal, finished)).toBe(true);
    expect(hook.actual().saveDraft(proposal, finished)).toBe(false);
  });
  expect(writes()).toEqual([{ ...proposal, operationId: expect.any(String) }]);
  expect(finished).not.toHaveBeenCalled();
  await act(async () => {
    response.resolve(receipt);
    await vi.waitFor(() => expect(finished).toHaveBeenCalledOnce());
  });
  expect(hook.celebrate).toHaveBeenCalledOnce();
  expect(hook.actual().draft).toMatchObject({ config: receipt.avatar, baseRevision: receipt.avatarRevision });
});

it('conserva piezas y propuesta ante un conflicto y las ofrece en Deshacer al revisar el guardado', async () => {
  const hook = await abrirProbador(async () => { throw new ApiError(409, 'El personaje cambió.', 'avatar_conflict'); });
  ({ desmontar } = hook);
  const finished = vi.fn();
  await act(async () => {
    hook.actual().saveDraft(proposal, finished);
    await vi.waitFor(() => expect(finished).toHaveBeenCalledOnce());
  });
  expect(hook.celebrate).not.toHaveBeenCalled();
  expect(hook.actual().conflict).toBe(true);
  expect(hook.actual().draft).toMatchObject(proposal);
  await act(async () => { await hook.actual().reviewSaved(); });
  expect(hook.actual().conflict).toBe(false);
  expect(hook.actual().draft).toMatchObject({
    config: saved.avatar, baseRevision: saved.avatarRevision, undo: proposal.config, source: 'fotos', proposalId: proposal.proposalId,
  });
});

it('reintenta un guardado sin confirmar con las mismas piezas, revisión y recibo', async () => {
  const write = vi.fn().mockRejectedValueOnce(Error('No llegó la respuesta.'))
    .mockResolvedValueOnce({ avatar: proposal.config, avatarRevision: 8 });
  const hook = await abrirProbador(write);
  ({ desmontar } = hook);
  const finished = vi.fn();
  await act(async () => {
    hook.actual().saveDraft(proposal, finished);
    await vi.waitFor(() => expect(finished).toHaveBeenCalledOnce());
  });
  expect(hook.actual().draft).toMatchObject(proposal);
  expect(hook.actual().retry).toBeTypeOf('function');
  expect(hook.actual().error).toBe('No llegó la respuesta.');
  await act(async () => {
    hook.actual().retry?.();
    await vi.waitFor(() => expect(hook.celebrate).toHaveBeenCalledOnce());
  });
  expect(writes()).toEqual([writes()[0], writes()[0]]);
  expect(writes()[0]).toMatchObject(proposal);
});

it('conserva las piezas y la revisión para editar a mano si la propuesta ya no existe', async () => {
  const message = 'Esa propuesta ya no está disponible.';
  const hook = await abrirProbador(async () => { throw new ApiError(404, message); });
  ({ desmontar } = hook);
  const finished = vi.fn();
  await act(async () => {
    hook.actual().saveDraft(proposal, finished);
    await vi.waitFor(() => expect(finished).toHaveBeenCalledOnce());
  });
  expect(hook.actual().draft).toMatchObject({ config: proposal.config, baseRevision: proposal.baseRevision, source: 'manual' });
  expect(hook.actual().draft?.proposalId).toBeUndefined();
  expect(hook.actual().error).toBe(message);
});
