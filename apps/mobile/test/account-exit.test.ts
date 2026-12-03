import { describe, expect, it, vi } from 'vitest';
import { exitAccount } from '../src/features/account/account-exit';

function ports() {
  return { signOut: vi.fn(async () => ({})), deleteAccount: vi.fn(async () => ({})), clear: vi.fn(), leave: vi.fn() };
}
describe('salidas de cuenta conservan los datos si fallan', () => {
  it('no borra la caché ni sale si el servidor rechaza cerrar sesión', async () => {
    const p = { ...ports(), signOut: vi.fn(async () => ({ error: { message: 'PRIVATE_PROVIDER_DETAIL' } })) };
    const error = await exitAccount('signOut', p);
    expect(error).toContain('No pude cerrar');
    expect(error).not.toContain('PRIVATE_PROVIDER_DETAIL');
    expect(p.clear).not.toHaveBeenCalled();
    expect(p.leave).not.toHaveBeenCalled();
    expect(p.deleteAccount).not.toHaveBeenCalled();
  });
  it('espera confirmación del servidor antes de limpiar y navegar', async () => {
    const p = ports();
    let resolve!: (result: {}) => void;
    p.deleteAccount.mockImplementation(() => new Promise((r) => { resolve = r; }));
    const pending = exitAccount('deleteAccount', p);
    expect(p.clear).not.toHaveBeenCalled();
    resolve({});
    expect(await pending).toBeNull();
    expect(p.clear).toHaveBeenCalledOnce();
    expect(p.leave).toHaveBeenCalledOnce();
    expect(p.signOut).not.toHaveBeenCalled();
  });
  it('errores de red son recuperables y no exponen excepciones', async () => {
    const p = ports();
    p.deleteAccount.mockRejectedValue(new Error('SECRET'));
    const error = await exitAccount('deleteAccount', p);
    expect(error).toContain('conexión');
    expect(error).not.toContain('SECRET');
    expect(p.clear).not.toHaveBeenCalled();
    expect(p.leave).not.toHaveBeenCalled();
  });
});
