import { afterEach, describe, expect, it, vi } from 'vitest';
import { matchCommand, matchSafetyCommand } from '../src/lib/voice/commands';
import { therapyCommands } from '../src/features/actividades/movimiento/therapy-commands';
import { runChairCount } from '../src/features/actividades/movimiento/therapy-countdown';

type Context = Parameters<typeof therapyCommands>[0];
const initial: Context = { setup: 'inicio', step: 'inicio', mode: 'mira', paused: false, camera: false, cameraAvailable: true, tries: 0, demo: false };
const actions = {
  pause: vi.fn(), resume: vi.fn(), start: vi.fn(), notReady: vi.fn(), example: vi.fn(), placed: vi.fn(), cameraOff: vi.fn(),
  openLetters: vi.fn(), closeLetters: vi.fn(), pickLetter: vi.fn(), startBalance: vi.fn(), noBalance: vi.fn(),
  notWalking: vi.fn(), walkDone: vi.fn(), answerOnce: vi.fn(), startChair: vi.fn(), chairFailed: vi.fn(), again: vi.fn(), save: vi.fn(),
};

afterEach(() => { vi.clearAllMocks(); vi.useRealTimers(); });

describe('Terapia sin tocar el teléfono durante la prueba', () => {
  it('la confirmación de seguridad es explícita y cámara requiere elegirla', () => {
    const commands = therapyCommands(initial, actions);
    expect(matchCommand(['no estoy listo'], commands)).toBeNull();
    matchCommand(['no'], commands)!.run();
    expect(actions.notReady).toHaveBeenCalledOnce();
    expect(actions.start).not.toHaveBeenCalled();
    matchCommand(['sí'], commands)!.run();
    expect(actions.start).toHaveBeenLastCalledWith(false);
    matchCommand(['sí con cámara'], commands)!.run();
    expect(actions.start).toHaveBeenLastCalledWith(true);
    expect(matchCommand(['sí con cámara'], therapyCommands({ ...initial, cameraAvailable: false }, actions))).toBeNull();
  });

  it('«sí» arranca con la opción de cámara marcada en pantalla', () => {
    matchCommand(['sí'], therapyCommands({ ...initial, chosenCamera: true }, actions))!.run();
    expect(actions.start).toHaveBeenLastCalledWith(true);
    matchCommand(['empezar'], therapyCommands({ ...initial, chosenCamera: true, cameraAvailable: false }, actions))!.run();
    expect(actions.start).toHaveBeenLastCalledWith(false);
    matchCommand(['sí sin cámara'], therapyCommands({ ...initial, chosenCamera: true }, actions))!.run();
    expect(actions.start).toHaveBeenLastCalledWith(false);
  });

  it('la postura preparada arranca por voz con cámara y el malestar puede detenerla', () => {
    const active: Context = { ...initial, setup: null, step: 'equilibrio', camera: true };
    const commands = therapyCommands(active, actions);
    const match = matchCommand(['listo'], commands);
    match!.run();
    expect(actions.startBalance).toHaveBeenCalledOnce();
    expect(matchCommand(['no estoy listo'], commands)).toBeNull();
    matchSafetyCommand('me estoy mareando, me falta el aire', commands)!.run();
    expect(actions.pause).toHaveBeenCalledOnce();
    const paused = therapyCommands({ ...active, paused: true }, actions);
    matchCommand(['listo'], paused)!.run();
    expect(actions.resume).toHaveBeenCalledOnce();
    expect(actions.startBalance).toHaveBeenCalledOnce();
  });

  it('sin cámara el inicio de equilibrio le corresponde al acompañante', () => {
    const commands = therapyCommands({ ...initial, setup: null, step: 'equilibrio' }, actions);
    expect(matchCommand(['listo'], commands)).toBeNull();
  });

  it('la voz no sustituye al acompañante para marcar el tiempo de los cuatro metros', () => {
    const walk: Context = { ...initial, setup: null, step: 'marcha', mode: 'midiendo', camera: true };
    expect(matchCommand(['llegó'], therapyCommands(walk, actions))).toBeNull();
    const afterOne = therapyCommands({ ...walk, mode: 'mira', tries: 1 }, actions);
    matchCommand(['siguiente'], afterOne)!.run();
    expect(actions.walkDone).toHaveBeenCalledOnce();
    expect(actions.notWalking).not.toHaveBeenCalled();
  });

  it('acepta «un intento basta» después de una marcha registrada', () => {
    const walk: Context = { ...initial, setup: null, step: 'marcha' };
    expect(matchSafetyCommand('un intento basta', therapyCommands(walk, actions))?.label).toBe('Pausa');
    expect(matchSafetyCommand('un intento basta', therapyCommands({ ...walk, tries: 1, mode: 'midiendo' }, actions))?.label).toBe('Pausa');
    const afterOne = therapyCommands({ ...walk, tries: 1 }, actions);
    expect(matchSafetyCommand('un intento basta', afterOne)).toBeNull();
    expect(matchSafetyCommand('un intento basta, me mareo', afterOne)?.label).toBe('Pausa');
    matchCommand(['un intento basta'], afterOne)?.run();
    expect(actions.walkDone).toHaveBeenCalledOnce();
  });
});

describe('señal de la silla', () => {
  it('solo avanza cuando se oyó el número aunque el temporizador ya terminó', async () => {
    vi.useFakeTimers();
    let finish!: (ok: boolean) => void;
    const next = vi.fn();
    const lost = vi.fn();
    const cancel = runChairCount(new Promise((resolve) => { finish = resolve; }), 1000, next, lost);
    await vi.advanceTimersByTimeAsync(1000);
    expect(next).not.toHaveBeenCalled();
    finish(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(next).toHaveBeenCalledOnce();
    expect(lost).not.toHaveBeenCalled();
    cancel();
  });

  it('pausa, fallo de voz y espera agotada nunca disparan el reloj', async () => {
    vi.useFakeTimers();
    let finish!: (ok: boolean) => void;
    const next = vi.fn();
    const lost = vi.fn();
    const cancel = runChairCount(new Promise((resolve) => { finish = resolve; }), 1000, next, lost);
    cancel();
    finish(true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(next).not.toHaveBeenCalled();
    expect(lost).not.toHaveBeenCalled();

    const failed = runChairCount(Promise.resolve(false), 0, next, lost);
    await vi.advanceTimersByTimeAsync(0);
    expect(lost).toHaveBeenCalledOnce();
    failed();
    const stalled = runChairCount(new Promise((resolve) => { finish = resolve; }), 0, next, lost);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(lost).toHaveBeenCalledTimes(2);
    finish(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(next).not.toHaveBeenCalled();
    stalled();
  });
});
