import { type AvatarPhotoChange, type AvatarPhotoResult, type AvatarPhotoRound, DEFAULT_AVATAR } from '@mundoazul/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AvatarPhotoFlow } from '../src/lib/avatar-photo/session';

/*
 * El candidato de las fotos se dibuja con el dibujante compartido: dos
 * imágenes fijadas mientras se muestran o se comparan, y soltadas al
 * terminar, cancelar, fallar o llegar tarde. Lo que cambió se dice con
 * palabras del estudio, sin códigos.
 */

const leases = vi.hoisted(() => ({
  live: new Map<string, number>(),
  requested: [] as string[],
  pending: new Map<string, { resolve(uri: string): void; reject(error: Error): void }>(),
  manual: false,
}));

vi.mock('../src/lib/previews/shared-cache', () => ({
  requestPreview: (source: { key: string }) => {
    leases.requested.push(source.key);
    leases.live.set(source.key, (leases.live.get(source.key) ?? 0) + 1);
    let active = true;
    let settle!: { resolve(uri: string): void; reject(error: Error): void };
    const promise = new Promise<string>((resolve, reject) => (settle = { resolve, reject }));
    if (leases.manual) leases.pending.set(source.key, settle);
    else settle.resolve(`data:image/png;base64,${'Q'.repeat(120)}`);
    return {
      promise,
      release: () => {
        if (!active) return;
        active = false;
        leases.live.set(source.key, leases.live.get(source.key)! - 1);
        settle.reject(new Error('preview_released'));
      },
    };
  },
}));
vi.mock('../src/lib/avatar-photo/photo-files', () => ({
  encodeAvatarRender: async (uri: string) => {
    if (!uri.startsWith('data:image/png;base64,')) throw new Error('No pude leer el dibujo del candidato.');
    return { data: uri.slice(22), mediaType: 'image/png' as const };
  },
}));

const { renderCandidate } = await import('../src/features/avatar/candidate-render');
const { describeChanges, plainReason, valueLabel } = await import('../src/features/avatar/photo-changes');

const held = () => [...leases.live.values()].reduce((a, b) => a + b, 0);

beforeEach(() => {
  leases.live.clear();
  leases.requested.length = 0;
  leases.pending.clear();
  leases.manual = false;
});

describe('dibujo del candidato', () => {
  it('dibuja busto y figura del candidato tal cual y los mantiene hasta soltarlos', async () => {
    const config = { ...DEFAULT_AVATAR, hand: 'canasta' as const, handColor: '#3B6FD8' };
    const drawn = await renderCandidate(config, new AbortController().signal);
    expect(drawn.images.map((i) => i.view)).toEqual(['busto', 'figura']);
    expect(drawn.images.every((i) => i.mediaType === 'image/png' && i.data.length >= 100)).toBe(true);
    expect(leases.requested.some((k) => k.includes(':figura:') && k.includes('hand=canasta'))).toBe(true);
    expect(held()).toBe(2);
    drawn.release();
    drawn.release();
    expect(held()).toBe(0);
  });

  it('cancelar a medio dibujo suelta las dos imágenes y no deja nada fijado', async () => {
    leases.manual = true;
    const abort = new AbortController();
    const pending = renderCandidate(DEFAULT_AVATAR, abort.signal);
    leases.pending.values().next().value!.resolve(`data:image/png;base64,${'Q'.repeat(120)}`);
    abort.abort();
    await expect(pending).rejects.toThrow('Se canceló');
    expect(held()).toBe(0);
  });

  it('si una vista falla, la otra se suelta', async () => {
    leases.manual = true;
    const pending = renderCandidate(DEFAULT_AVATAR, new AbortController().signal);
    const [first, second] = [...leases.pending.values()];
    first!.resolve(`data:image/png;base64,${'Q'.repeat(120)}`);
    second!.reject(new Error('preview_timeout'));
    await expect(pending).rejects.toThrow('preview_timeout');
    expect(held()).toBe(0);
  });

  it('con el ajuste real: las imágenes siguen fijadas al refinar y se sueltan al cancelar', async () => {
    const result = (body: AvatarPhotoRound): AvatarPhotoResult => ({
      operationId: body.operationId,
      round: body.round,
      baseRevision: body.baseRevision,
      catalogVersion: 'avatar-pieces-4.1',
      proposal: { ...(body.candidate?.config ?? body.baseConfig), hatColor: body.round ? '#654321' : '#123456' },
      changes: [],
      seesCane: false,
      canRefine: body.round < 2,
    });
    const sent: AvatarPhotoRound[] = [];
    const flow = new AvatarPhotoFlow({
      id: () => '10000000-0000-4000-8000-000000000001',
      code: () => null,
      prepare: async () => ({ uri: 'cara', data: 'A'.repeat(100), mediaType: 'image/jpeg' }),
      remove: () => {},
      cancel: async () => {},
      write: async (_owner, body) => {
        sent.push(body);
        return result(body);
      },
      render: renderCandidate,
    });
    flow.open({ userId: 'u', sessionId: 's' }, DEFAULT_AVATAR, 3);
    await flow.keep('cara', 'foto', false);
    await flow.analyze();
    expect(flow.snapshot().phase).toBe('review');
    expect(held()).toBe(2);
    await flow.refine();
    // El refinamiento manda las dos vistas reales del candidato anterior.
    expect(sent[1]?.candidate?.renders.map((r) => r.view)).toEqual(['busto', 'figura']);
    expect(sent[1]?.candidate?.config.hatColor).toBe('#123456');
    expect(held()).toBe(2);
    flow.cancel();
    expect(held()).toBe(0);
    expect(flow.manualDraft()).toMatchObject({ baseRevision: 3, source: 'fotos', config: { hatColor: '#654321' } });
  });
});

describe('lo que cambiaron las fotos, en palabras', () => {
  const change = (field: AvatarPhotoChange['field'], before: string | number, after: string | number, reason: string): AvatarPhotoChange => ({ field, before, after, reason });

  it('nombra controles, piezas, medidas y tonos como el estudio', () => {
    expect(valueLabel('hairStyle', 'cola')).toBe('Cola');
    expect(valueLabel('height', 1)).toBe('Alta');
    expect(valueLabel('topColor', '#3B6FD8')).toBe('Azul');
    expect(valueLabel('topColor', '#3A6ED9')).toBe('Parecido a azul');
    const lines = describeChanges(
      [change('hatColor', '#D64545', '#2E9E5B', 'La cinta se ve verde.'), change('hairStyle', 'corto', 'cola', 'Lleva el pelo atado.')],
      { ...DEFAULT_AVATAR, hat: 'sombrero-paja' },
    );
    expect(lines.map((l) => l.title)).toEqual(['Peinado', 'Color de la cinta']);
    expect(lines[1]).toMatchObject({ before: 'Rojo', after: 'Verde', reason: 'La cinta se ve verde.' });
  });

  it('nunca muestra alias, identificadores, códigos de color ni datos crudos', () => {
    const reason = plainReason('Elegí PE-15 {"hairStyle":"cola"} por la foto 1f0e4a52-3b1c-4d2e-9f00-123456789abc con #AABBCC.');
    expect(reason).not.toMatch(/PE-15|\{|\}|1f0e4a52|#AABBCC/);
    expect(reason).toMatch(/Elegí/);
    expect(plainReason('PE-15 #AABBCC')).toBe('Así se veía en tus fotos.');
    expect(plainReason('Llevas el cabello atado atrás (PE-15).')).toBe('Llevas el cabello atado atrás.');
  });
});
