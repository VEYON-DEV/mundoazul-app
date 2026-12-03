import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { events, native } = vi.hoisted(() => {
  const events = new Map<string, (event: never) => void>();
  return { events, native: {
    isRecognitionAvailable: () => true, supportsOnDeviceRecognition: () => true,
    getSupportedLocales: async () => ({ locales: ['es-ES'], installedLocales: ['es-ES'] }),
    getStateAsync: vi.fn<() => Promise<'inactive' | 'recognizing'>>().mockResolvedValue('recognizing'),
    addListener: (name: string, callback: (event: never) => void) => { events.set(name, callback); return { remove() {} }; },
    start: vi.fn(), stop: vi.fn(), abort: vi.fn(),
  } };
});
vi.mock('react-native', () => ({ Platform: { OS: 'android', Version: 35 } }));
vi.mock('../src/lib/voice/native', () => ({ Recognition: native }));
import { Recognizer, type ListenSession } from '../src/lib/voice/stt';

function session(): ListenSession {
  return { continuous: false, hints: [], onPartial: vi.fn(), onFinal: vi.fn(), onEnd: vi.fn() };
}
function emit(name: string, event: unknown = {}) { events.get(name)?.(event as never); }
beforeEach(() => { events.clear(); vi.clearAllMocks(); });
afterEach(() => vi.useRealTimers());

describe('reconocedor y cambio de turnos', () => {
  it('entrega el micrófono a Groq solo después del cierre nativo', async () => {
    const recognizer = new Recognizer();
    recognizer.start({ ...session(), continuous: true, localOnly: true });
    let released = false;
    const wait = recognizer.release().then((idle) => { released = idle; });
    await Promise.resolve();
    expect(released).toBe(false);
    emit('end');
    await wait;
    expect(released).toBe(true);
  });

  it('sin confirmación nativa de cierre no autoriza otra captura', async () => {
    vi.useFakeTimers();
    const recognizer = new Recognizer();
    recognizer.start(session());
    const wait = recognizer.release();
    await vi.advanceTimersByTimeAsync(1501);
    await expect(wait).resolves.toBe(false);
  });
  it('espera fin de captura antigua y descarta sus resultados al interrumpir', () => {
    const recognizer = new Recognizer();
    const a = session(); const b = session();
    recognizer.start(a);
    recognizer.start(b);
    expect(native.start).toHaveBeenCalledTimes(1);
    emit('result', { results: [{ transcript: 'dato viejo' }], isFinal: true });
    expect(a.onFinal).not.toHaveBeenCalled();
    emit('end');
    expect(a.onEnd).toHaveBeenCalledWith('aborted');
    expect(native.start).toHaveBeenCalledTimes(2);
    emit('result', { results: [{ transcript: 'sentado' }], isFinal: true });
    expect(b.onFinal).toHaveBeenCalledWith(['sentado']);
  });

  it('sin confirmación de abortar falla cerrado en lugar de pasar resultados a otro turno', async () => {
    vi.useFakeTimers();
    const recognizer = new Recognizer();
    const a = session(); const b = session();
    recognizer.start(a);
    recognizer.start(b);
    await vi.advanceTimersByTimeAsync(1501);
    expect(b.onEnd).toHaveBeenCalledWith('busy');
    expect(native.start).toHaveBeenCalledTimes(1);
    emit('result', { results: [{ transcript: 'tardío' }], isFinal: true });
    expect(b.onFinal).not.toHaveBeenCalled();
    const c = session();
    recognizer.start(c);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.onEnd).toHaveBeenCalledWith('busy');
    expect(native.start).toHaveBeenCalledTimes(1);
    emit('end');
    recognizer.start(session());
    expect(native.start).toHaveBeenCalledTimes(2);
  });

  it('hey usa el español instalado y exige reconocimiento local sin degradar a nube', async () => {
    const recognizer = new Recognizer();
    await recognizer.prepare();
    recognizer.start({ ...session(), continuous: true, localOnly: true });
    expect(native.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'es-ES', requiresOnDeviceRecognition: true }));
    expect(native.start).not.toHaveBeenCalledWith(expect.objectContaining({ androidRecognitionServicePackage: expect.anything() }));
  });

  it('recupera un end perdido solo si el servicio confirma que ya está inactivo', async () => {
    vi.useFakeTimers();
    const recognizer = new Recognizer();
    recognizer.start(session());
    recognizer.abort();
    await vi.advanceTimersByTimeAsync(1501);
    native.getStateAsync.mockResolvedValueOnce('inactive');
    const next = session();
    recognizer.start(next);
    emit('result', { results: [{ transcript: 'viejo' }], isFinal: true });
    expect(next.onFinal).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(native.start).toHaveBeenCalledTimes(2);
    emit('result', { results: [{ transcript: 'nuevo' }], isFinal: true });
    expect(next.onFinal).toHaveBeenCalledWith(['nuevo']);
  });

  it('cancelar invalida una consulta de recuperación que termina tarde', async () => {
    vi.useFakeTimers();
    const recognizer = new Recognizer();
    recognizer.start(session()); recognizer.abort();
    await vi.advanceTimersByTimeAsync(1501);
    let resolve!: (state: 'inactive') => void;
    native.getStateAsync.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const next = session();
    recognizer.start(next); recognizer.abort(true);
    resolve('inactive');
    await vi.advanceTimersByTimeAsync(0);
    expect(next.onEnd).toHaveBeenCalledWith('aborted');
    expect(native.start).toHaveBeenCalledTimes(1);
  });

  it('un servicio de idiomas colgado no bloquea el arranque del micrófono', async () => {
    vi.useFakeTimers();
    const lookup = vi.spyOn(native, 'getSupportedLocales').mockImplementationOnce(() => new Promise(() => {}));
    const ready = new Recognizer().prepare();
    await vi.advanceTimersByTimeAsync(2000);
    await expect(ready).resolves.toBeUndefined();
    lookup.mockRestore();
  });

  it('prueba otra variante de español tras un rechazo de idioma sin cerrar el turno', () => {
    const recognizer = new Recognizer();
    const turn = session();
    recognizer.start(turn);
    emit('error', { error: 'language-not-supported' });
    expect(native.start).toHaveBeenCalledTimes(1);
    emit('end');
    expect(turn.onEnd).not.toHaveBeenCalled();
    expect(native.start).toHaveBeenLastCalledWith(expect.objectContaining({ lang: 'es-419' }));
    emit('result', { results: [{ transcript: 'quiero hacer ejercicio' }], isFinal: true });
    expect(turn.onFinal).toHaveBeenCalledWith(['quiero hacer ejercicio']);
    emit('end');
    expect(turn.onEnd).toHaveBeenCalledOnce();
    expect(turn.onEnd).toHaveBeenCalledWith(null);
  });

  it('agota las variantes sin bucles y no usa nube para activar hey', () => {
    const recognizer = new Recognizer();
    const turn = { ...session(), continuous: true, localOnly: true };
    recognizer.start(turn);
    for (let i = 0; i < 4; i++) {
      emit('error', { error: 'language-not-supported' });
      emit('end');
    }
    expect(native.start).toHaveBeenCalledTimes(4);
    for (const [options] of native.start.mock.calls) expect(options).toMatchObject({ requiresOnDeviceRecognition: true });
    expect(turn.onEnd).toHaveBeenCalledOnce();
    expect(turn.onEnd).toHaveBeenCalledWith('language-not-supported');
  });

  it('cancelar durante el rechazo de idioma impide reintentos y resultados tardíos', () => {
    const recognizer = new Recognizer();
    const turn = session();
    recognizer.start(turn);
    emit('error', { error: 'language-not-supported' });
    recognizer.abort(true);
    emit('end');
    emit('result', { results: [{ transcript: 'resultado cancelado' }], isFinal: true });
    expect(native.start).toHaveBeenCalledTimes(1);
    expect(turn.onEnd).toHaveBeenCalledWith('aborted');
    expect(turn.onFinal).not.toHaveBeenCalled();
  });
});
