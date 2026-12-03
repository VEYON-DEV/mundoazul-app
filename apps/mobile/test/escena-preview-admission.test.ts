import { afterEach, expect, it, vi } from 'vitest';
import { closePreviewRenderer, renderPreview } from '../src/lib/previews/renderer';
import { requestPreview } from '../src/lib/previews/shared-cache';
import { escenaGl } from '../src/world/escena-gl';

vi.mock('../src/lib/previews/renderer', () => ({
  closePreviewRenderer: vi.fn(),
  renderPreview: vi.fn(),
  removePreview: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

it('reserva GL al encolar la tarjeta y espera a cerrar el renderer antes de conceder el lienzo de Hoy', async () => {
  let idle!: () => void;
  let close!: () => void;
  vi.stubGlobal('requestIdleCallback', (run: () => void) => { idle = run; });
  vi.mocked(renderPreview).mockResolvedValue('card.png');
  vi.mocked(closePreviewRenderer).mockReturnValue(new Promise<void>((resolve) => { close = resolve; }));

  const card = requestPreview({ key: 'carta', escena: true, create: vi.fn() });
  const hero = Symbol('hero');
  try {
    expect(renderPreview).not.toHaveBeenCalled();
    expect(escenaGl.claimLive(hero)).toBeNull();
    idle();
    expect(await card.promise).toBe('card.png');
    expect(closePreviewRenderer).toHaveBeenCalledOnce();
    expect(escenaGl.claimLive(hero)).toBeNull();
  } finally {
    close();
    card.release();
  }
  await vi.waitFor(() => expect(escenaGl.snapshot().captures).toBe(0));
  const release = escenaGl.claimLive(hero);
  expect(release).not.toBeNull();
  release?.();
});
