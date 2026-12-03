import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiModels } from '../src/ai/models.js';
const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock('ai', async (original) => ({ ...await original<object>(), generateText: generate }));
import { AvatarAiService } from '../src/avatar-ai/avatar-ai.service.js';

const photos = [{ data: 'imagen-sintetica-no-real', mediaType: 'image/jpeg' as const, kind: 'cara' as const }];
function fixture() {
  const withFallback = vi.fn(async (_task, run) => run({}, 'anthropic'));
  const service = new AvatarAiService({ providers: ['anthropic'], withFallback } as unknown as AiModels);
  return { service, withFallback };
}
beforeEach(() => {
  generate.mockReset();
  generate.mockResolvedValue({ output: {
    ...DEFAULT_AVATAR, hairStyle: 'melena-larga', facialHair: 'barba-completa', bastonVisible: true,
    observations: { personVisible: true, hairLength: 'corto', facialHair: 'ninguno', glassesVisible: false },
  } });
});
describe('avatar desde fotos, sin proveedor real', () => {
  it('aplica evidencia a la respuesta del modelo y deja el bastón para confirmar', async () => {
    const { service } = fixture();
    const result = await service.propose('persona', photos);
    expect(result.proposal).toMatchObject({ hairStyle: 'corto', facialHair: 'ninguno', glasses: 'ninguno', hand: 'ninguno' });
    expect(result.seesCane).toBe(true);
  });
  it('no envía una foto de cuerpo como si fuera de cara', async () => {
    const { service, withFallback } = fixture();
    await expect(service.propose('persona', [{ ...photos[0]!, kind: 'cuerpo' }])).rejects.toMatchObject({ status: 400 });
    expect(withFallback).not.toHaveBeenCalled();
  });
  it('mantiene compatibilidad con la primera foto sin kind y etiqueta la segunda por su propósito', async () => {
    const { service } = fixture();
    await service.propose('persona', [{ data: 'cara-ficticia', mediaType: 'image/jpeg' }, { ...photos[0]!, kind: 'cuerpo' }]);
    const request = generate.mock.calls[0]?.[0];
    const labels = request.messages[0].content.filter((p: { type: string }) => p.type === 'text').map((p: { text: string }) => p.text).join(' ');
    expect(labels).toContain('CARA:'); expect(labels).toContain('CUERPO:');
  });
  it('respeta una foto explícita de cara aunque llegue después de la de cuerpo', async () => {
    const { service } = fixture();
    await service.propose('persona', [{ ...photos[0]!, kind: 'cuerpo' }, photos[0]!]);
    const content = generate.mock.calls[0]?.[0].messages[0].content;
    expect(content[3].text).toContain('CARA:');
  });
});
