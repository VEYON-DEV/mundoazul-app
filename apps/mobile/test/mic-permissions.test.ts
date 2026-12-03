import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { appState, listeners, native } = vi.hoisted(() => {
  const listeners = new Set<(state: string) => void>();
  return {
    listeners,
    appState: { currentState: 'active', addEventListener: (_: string, fn: (state: string) => void) => {
      listeners.add(fn); return { remove: () => listeners.delete(fn) };
    } },
    native: { getPermissionsAsync: vi.fn(), requestPermissionsAsync: vi.fn() },
  };
});
vi.mock('react-native', () => ({ AppState: appState }));
vi.mock('../src/lib/voice/native', () => ({ Recognition: native }));
import { MicPermissions,capturePermission } from '../src/lib/voice/mic-permissions';

beforeEach(() => {
  appState.currentState = 'active'; listeners.clear();
  native.getPermissionsAsync.mockReset().mockResolvedValue({ granted: true, canAskAgain: true });
  native.requestPermissionsAsync.mockReset().mockResolvedValue({ granted: true, canAskAgain: true });
});
afterEach(() => vi.useRealTimers());

describe('permiso de micrófono y ciclo de Android', () => {
  it('una continuación automática vuelve a comprobar un permiso revocado sin abrir otro diálogo',async()=>{
    const permissions=new MicPermissions(),capture={permission:(ask:boolean)=>permissions.check(ask)};
    expect(await capturePermission(capture,false,true)).toBe('granted');
    native.getPermissionsAsync.mockResolvedValue({granted:false,canAskAgain:true});
    expect(await capturePermission(capture,false,true)).toBe('undetermined');expect(native.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(await capturePermission(capture,true,false)).toBe('undetermined');expect(native.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(await capturePermission(capture,true,true)).toBe('granted');expect(native.requestPermissionsAsync).toHaveBeenCalledOnce();
  });
  it('con permiso concedido nunca abre GrantPermissionsActivity al tocar el micrófono', async () => {
    const permissions = new MicPermissions();
    expect(await permissions.check(true)).toBe('granted');
    expect(native.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(permissions.requesting).toBe(false);
  });

  it('una consulta o denegación permanente no muestra un diálogo', async () => {
    native.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true });
    expect(await new MicPermissions().check(false)).toBe('undetermined');
    native.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false });
    expect(await new MicPermissions().check(true)).toBe('denied');
    expect(native.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('deduplica pedidos y mantiene la protección hasta volver del diálogo al foreground', async () => {
    vi.useFakeTimers();
    native.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    native.requestPermissionsAsync.mockImplementation(async () => {
      appState.currentState = 'inactive';
      return { granted: true, canAskAgain: true };
    });
    const permissions = new MicPermissions();
    const a = permissions.check(true); const b = permissions.check(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(native.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(permissions.requesting).toBe(true);
    appState.currentState = 'active'; listeners.forEach((fn) => fn('active'));
    expect(await a).toBe('granted'); expect(await b).toBe('granted');
    expect(permissions.requesting).toBe(false);
    expect(listeners.size).toBe(0);
  });

  it('si la persona deja la app durante el diálogo libera la espera de forma acotada', async () => {
    vi.useFakeTimers();
    native.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    native.requestPermissionsAsync.mockImplementation(async () => {
      appState.currentState = 'background';
      return { granted: false, canAskAgain: false };
    });
    const permissions = new MicPermissions();
    const result = permissions.check(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe('denied');
    expect(permissions.requesting).toBe(false);
    expect(listeners.size).toBe(0);
  });
});
