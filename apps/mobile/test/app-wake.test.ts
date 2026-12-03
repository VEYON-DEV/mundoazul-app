import { describe, expect, it, vi } from 'vitest';
import type { PcmCapture } from '../modules/voice-capture';
import { authorizedCapture } from '../src/lib/voice/capture-authority';
import { wantsRest } from '../src/features/actividades/movimiento/movement-safety';
import { matchCommand } from '../src/lib/voice/commands';

function setup(withWake = true) {
  const native = { start: vi.fn(async () => {}), startForCompanion: vi.fn(async () => {}), ...(withWake ? { startAfterWake: vi.fn(async () => {}) } : {}),
    snapshot: vi.fn(), stop: vi.fn(), cancel: vi.fn(), addListener: vi.fn() };
  let state: { foreground: boolean; companionSessionId: string | null; companionCaptureEpoch: number | null; appWake?: number | null } =
    { foreground: true, companionSessionId: null, companionCaptureEpoch: null, appWake: 3 };
  return { native, set: (next: typeof state) => { state = next; }, capture: authorizedCapture(native as PcmCapture, () => state)! };
}

describe('«hola» dentro de la app (Android, Acompañarme apagado)', () => {
  it('el turno que abrió el llamado pide lo dicho junto al «hola», solo con su número', async () => {
    const { capture, native, set } = setup();
    await capture.start('turn');
    expect(native.startAfterWake).toHaveBeenCalledWith('turn', 3); expect(native.start).not.toHaveBeenCalled();
    // Un toque cualquiera no trae nada; un número inválido tampoco.
    for (const appWake of [null, undefined, 1.5, NaN]) { set({ foreground: true, companionSessionId: null, companionCaptureEpoch: null, appWake }); await capture.start('tap'); }
    expect(native.start).toHaveBeenCalledTimes(4); expect(native.startAfterWake).toHaveBeenCalledTimes(1);
  });
  it('acompañando manda el permiso de Acompañarme y detrás nunca graba', async () => {
    const { capture, native, set } = setup();
    set({ foreground: false, companionSessionId: 'current', companionCaptureEpoch: 2, appWake: 3 });
    await capture.start('turn');
    expect(native.startForCompanion).toHaveBeenCalledWith('turn', 'current', 2); expect(native.startAfterWake).not.toHaveBeenCalled();
    set({ foreground: false, companionSessionId: null, companionCaptureEpoch: null, appWake: 3 });
    await expect(capture.start('turn')).rejects.toThrow('capture-foreground-required');
  });
  it('un módulo anterior sin esa función abre el turno como siempre', async () => {
    const { capture, native } = setup(false);
    await capture.start('turn');
    expect(native.start).toHaveBeenCalledWith('turn');
  });
  it('«hola, descansar» de un tirón pausa la rutina y Mi prueba física', () => {
    expect(wantsRest('Hola, descansar.')).toBe(true);
    expect(wantsRest('Oye, quiero descansar un rato')).toBe(true);
    const pause = { phrases: ['descansar', 'pausa', 'descanso', 'detente', 'para', 'parar', 'basta'], label: 'Pausa', run: () => {} };
    expect(matchCommand(['Hola, descansar.'], [pause])).toBe(pause);
  });
});
