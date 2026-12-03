import { describe, expect, it } from 'vitest';
import { CompanionOwner, guidanceGoal } from '../src/lib/voice/companion-session';

describe('sesión explícita del compañero', () => {
  it('no reconcilia el estado inactivo al volver de un permiso mientras espera el inicio', async () => {
    const owner = new CompanionOwner();
    const id = owner.begin('account-a');
    let reads = 0;
    expect(await owner.readStatus(async () => { reads++; return { active: false }; })).toBeNull();
    expect(reads).toBe(0);
    expect(owner.owns(id, 'account-a')).toBe(true);
    expect(owner.accept(id, 'account-a')).toBe(true);
    expect(await owner.readStatus(async () => ({ active: true, sessionId: id }))).toEqual({ active: true, sessionId: id });
  });
  it('descarta una respuesta inactiva pedida antes de iniciar otra sesión', async () => {
    const owner = new CompanionOwner();
    let resolve!: (value: { active: boolean }) => void;
    const status = owner.readStatus(() => new Promise<{ active: boolean }>(done => { resolve = done; }));
    const id = owner.begin('account-a');
    owner.accept(id, 'account-a');
    resolve({ active: false });
    expect(await status).toBeNull();
    expect(owner.owns(id, 'account-a')).toBe(true);
  });
  it('un resultado tardío no se reconcilia después de detener y volver a iniciar', async () => {
    const owner = new CompanionOwner();
    const old = owner.begin('account-a'); owner.accept(old, 'account-a');
    let resolve!: (value: { active: boolean; sessionId: string }) => void;
    const status = owner.readStatus(() => new Promise<{ active: boolean; sessionId: string }>(done => { resolve = done; }));
    owner.stop(old); const next = owner.begin('account-a'); owner.accept(next, 'account-a');
    resolve({ active: false, sessionId: old });
    expect(await status).toBeNull();
    expect(owner.owns(next, 'account-a')).toBe(true);
  });
  it('detener durante el permiso o inicio invalida un resultado tardío', () => {
    const owner = new CompanionOwner();
    const id = owner.begin('account-a');
    owner.stop();
    expect(owner.accept(id, 'account-a')).toBe(false);
    expect(owner.owns(id, 'account-a')).toBe(false);
  });
  it('una cuenta nueva y una notificación vieja nunca controlan la sesión actual', () => {
    const owner = new CompanionOwner();
    const old = owner.begin('account-a');
    const current = owner.begin('account-b');
    expect(owner.accept(old, 'account-a')).toBe(false);
    expect(owner.accept(current, 'account-a')).toBe(false);
    expect(owner.accept(current, 'account-b')).toBe(true);
    expect(owner.stop(old)).toBe(false);
    expect(owner.owns(current, 'account-b')).toBe(true);
    expect(owner.stop(current)).toBe(true);
  });
  it('no reabre por un evento activo atrasado después de detener', () => {
    const owner = new CompanionOwner();
    const id = owner.begin('account-a');
    expect(owner.accept(id, 'account-a')).toBe(true);
    owner.stop(id);
    expect(owner.accept(id, 'account-a')).toBe(false);
  });
  it('lo que pidió hacer en otra app llega en una línea y acotado', () => {
    expect(guidanceGoal('  WhatsApp:\n mandar una foto\u200b a mi hija ')).toBe('WhatsApp: mandar una foto a mi hija');
    expect(guidanceGoal('x'.repeat(300))).toHaveLength(200);
    expect(guidanceGoal(' \n ')).toBeNull();
  });
});
