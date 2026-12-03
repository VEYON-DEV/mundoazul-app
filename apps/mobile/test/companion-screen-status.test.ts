import { describe, expect, it, vi } from 'vitest';
import { agentTurnRequestSchema, type ScreenObservation } from '@mundoazul/shared';

const { fetcher } = vi.hoisted(() => ({ fetcher: vi.fn() }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('../src/api/auth-client', () => ({ API_URL: 'https://api.test', authClient: { getCookie: async () => 'session=test' } }));
vi.mock('../src/api/http', () => ({ api: vi.fn() }));
vi.mock('../src/lib/voice/voice-fetch', () => ({ voiceFetch: fetcher }));
import { screenDetail, screenFields, screenUnavailable, SCREEN_RETRY } from '../src/lib/voice/companion-screen';
import { agentConnection, readCapabilities } from '../src/lib/voice/agent-connection';

const observation: ScreenObservation = { id: '10000000-0000-4000-8000-000000000001', revision: 1, packageName: 'com.whatsapp', windowId: 1,
  displayId: 0, capturedAt: new Date().toISOString(), validForMs: 15000, window: { left: 0, top: 80, right: 1080, bottom: 2320 },
  geometry: { widthPx: 1080, heightPx: 2400, rotation: 0, densityDpi: 420, bars: [], keyboard: null, cutout: [] }, nodes: [] };
const turn = { clientTurnId: '10000000-0000-4000-8000-000000000009', text: '¿Puedes ver mi pantalla?', surface: 'companion' as const,
  screen: 'companion:screen', clientCapabilities: { screenHints: 1 as const } };

describe('acompañando, por qué no hay imagen de la pantalla', () => {
  it('cada código del celular dice qué le falta a la persona', () => {
    expect(screenUnavailable('screen_off')).toBe('off');
    expect(screenUnavailable('accessibility_off')).toBe('permission');
    expect(screenUnavailable('screenshot_not_allowed')).toBe('permission');
    expect(screenUnavailable('unsupported_android')).toBe('unsupported');
    expect(screenUnavailable('secure_window')).toBe('protected');
    expect(screenUnavailable('magnification')).toBe('magnified');
    for (const code of ['changed', 'too_slow', 'screen_too_complex', 'timeout', 'invalid', 'permission_required', 'unknown']) expect(screenUnavailable(code)).toBe('failed');
    expect(SCREEN_RETRY.has('changed')).toBe(true); expect(SCREEN_RETRY.has('secure_window')).toBe(false); expect(SCREEN_RETRY.has('screen_off')).toBe(false);
  });
  it('solo códigos cortos viajan como detalle', () => {
    expect(screenDetail('secure_window')).toBe('secure_window');
    expect(screenDetail('Texto de la pantalla')).toBe('unknown');
    expect(screenDetail(undefined)).toBe('unknown');
  });
  it('el motivo va solo a una API que lo anunció, y el pedido es válido', () => {
    const look = { unavailable: 'permission' as const, detail: 'accessibility_off' };
    expect(screenFields(look, {})).toEqual({});
    const sent = { ...turn, ...screenFields(look, { screenStatus: 1 }) };
    expect(sent).toMatchObject({ screenUnavailable: 'permission', screenDetail: 'accessibility_off' });
    expect(agentTurnRequestSchema.safeParse(sent).success).toBe(true);
    expect(screenFields({ observation }, {})).toEqual({ observation });
    expect(screenFields(null, { screenStatus: 1 })).toEqual({});
  });
});

describe('lo que anuncia la API', () => {
  const answer = (body: object) => ({ ok: true, headers: { get: () => String(JSON.stringify(body).length) }, text: async () => JSON.stringify(body) });
  it('solo habilita lo que vino con 1', () => {
    expect(readCapabilities({ screenGuidance: 1, screenVision: 1, screenStatus: 1, viewReceipts: 1, appLaunch: true })).toEqual({
      screenGuidance: 1, screenVision: 1, screenStatus: 1, notebookViews: 1 });
    expect(readCapabilities({ camera: true })).toEqual({});
    expect(readCapabilities({ camera: 1 })).toEqual({ camera: 1 });
  });
  it('la cámara requiere un anuncio fresco y se desactiva cuando una API vieja no la anuncia', async () => {
    fetcher.mockResolvedValueOnce(answer({ camera: 1, screenStatus: 1 }));
    expect(await agentConnection('camera-session')).toMatchObject({ camera: 1, screenStatus: 1 });
    fetcher.mockRejectedValueOnce(new Error('timeout'));
    const fallback = await agentConnection('camera-session');
    expect(fallback.screenStatus).toBe(1);
    expect(fallback.camera).toBeUndefined();
    fetcher.mockResolvedValueOnce(answer({ screenStatus: 1 }));
    expect((await agentConnection('camera-session')).camera).toBeUndefined();
  });
  it('si la consulta no llega a tiempo, usa lo último que anunció a esta misma sesión, nunca a otra', async () => {
    fetcher.mockResolvedValueOnce(answer({ screenGuidance: 1, screenVision: 1, screenStatus: 1 }));
    expect(await agentConnection('session-a')).toMatchObject({ screenGuidance: 1, screenVision: 1, screenStatus: 1 });
    fetcher.mockRejectedValueOnce(new Error('timeout'));
    expect(await agentConnection('session-a')).toMatchObject({ screenGuidance: 1, screenVision: 1, screenStatus: 1 });
    fetcher.mockRejectedValueOnce(new Error('timeout'));
    const other = await agentConnection('session-b');
    expect(other.screenGuidance).toBeUndefined(); expect(other.screenStatus).toBeUndefined();
  });
});
