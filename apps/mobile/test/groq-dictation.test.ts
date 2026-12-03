import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaptureEvent, PcmCapture } from '../modules/voice-capture';
import { GroqDictation, type TranscriptionTransport } from '../src/lib/voice/groq-dictation';
import { finishVoiceInput } from '../src/lib/voice/input-end';
import { ConversationContinuation } from '../src/lib/voice/conversation-continuation';

function fixture() {
  let event!: (e: CaptureEvent) => void;
  const capture: PcmCapture = {
    start: vi.fn(async () => {}), cancel: vi.fn(async () => {}),
    snapshot: vi.fn(async () => ({ audio: 'fixture', bytes: 96000 })),
    stop: vi.fn(async () => ({ audio: 'fixture', bytes: 128000 })),
    addListener: (_name, callback) => { event = callback; return { remove: vi.fn() }; },
  };
  const transport: TranscriptionTransport = {
    create: vi.fn(async () => ({ id: 'fixture-id' })), cancel: vi.fn(async () => {}),
    transcribe: vi.fn(async (_id, _pcm, _sequence, final) => final ? 'respuesta final' : 'borrador'),
  };
  const callbacks = { onReady: vi.fn(), onPartial: vi.fn(), onFinal: vi.fn(), onEnd: vi.fn() };
  const input = new GroqDictation(capture, transport, () => crypto.randomUUID());
  return { capture, transport, callbacks, input,
    captureId: () => vi.mocked(capture.start).mock.calls[0]![0],
    nativeEvent: (e: CaptureEvent) => event(e),
    event: (bytes: number, rms = 0.03) => event({ id: vi.mocked(capture.start).mock.lastCall![0], active: true, bytes, rms }) };
}
afterEach(() => vi.useRealTimers());

describe('dictado Groq por turnos activados', () => {
  it('avisa el fin de la voz antes de la transcripción sin esperar la captura de cámara', async () => {
    const f = fixture();
    let nativePhoto!: () => void;
    let transcript!: (text: string) => void;
    const capturePhoto = vi.fn(() => new Promise<void>(resolve => { nativePhoto = resolve; }));
    vi.mocked(f.transport.transcribe).mockReturnValueOnce(new Promise(resolve => { transcript = resolve; }));
    await f.input.start({ ...f.callbacks, onSpeechEnd: () => { void capturePhoto(); } }, true);
    f.event(32000);
    const finished = f.input.stop();
    expect(capturePhoto).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(f.transport.transcribe).toHaveBeenCalledOnce());
    transcript('Esto.');
    await finished;
    expect(f.callbacks.onFinal).toHaveBeenCalledExactlyOnceWith(['Esto.']);
    nativePhoto();
  });

  it('la invitación automática termina en calma tras cinco segundos sin voz y retira la continuación',async()=>{
    const f=fixture(),continuation=new ConversationContinuation();continuation.begin('owner');
    let phase='listening';const error=vi.fn();
    const silence=vi.fn(()=>{continuation.stop();phase='hidden';});
    await f.input.start({...f.callbacks,onEnd:code=>finishVoiceInput(code,false,{silence,error})},false);
    f.event(160000,0);
    await vi.waitFor(()=>expect(silence).toHaveBeenCalledOnce());
    expect(phase).toBe('hidden');expect(error).not.toHaveBeenCalled();
    expect(continuation.next({owner:'owner',foreground:true,atHome:true,enabled:true,reader:false,micGranted:true,companion:false})).toBe(false);
    expect(f.transport.transcribe).not.toHaveBeenCalled();expect(f.callbacks.onFinal).not.toHaveBeenCalled();
    await f.input.release();
  });
  it('el silencio de una captura pedida a mano y los fallos reales conservan su aviso',async()=>{
    const f=fixture(),ports={silence:vi.fn(),error:vi.fn()};
    await f.input.start({...f.callbacks,onEnd:code=>finishVoiceInput(code,true,ports)},true);
    f.event(96000,0);await f.input.stop();
    expect(ports.error).toHaveBeenCalledExactlyOnceWith('no-speech');expect(ports.silence).not.toHaveBeenCalled();
    ports.error.mockClear();finishVoiceInput('network',false,ports);
    expect(ports.error).toHaveBeenCalledExactlyOnceWith('network');expect(ports.silence).not.toHaveBeenCalled();
    ports.error.mockClear();finishVoiceInput(null,false,ports);finishVoiceInput('aborted',false,ports);
    expect(ports.error).not.toHaveBeenCalled();expect(ports.silence).not.toHaveBeenCalled();
    await f.input.release();
  });
  it('una revocación nativa cancela el turno sin llamarla un fallo de sonido', async () => {
    const f = fixture();
    await f.input.start(f.callbacks, true);
    f.nativeEvent({ id: f.captureId(), active: false, bytes: 0, rms: 0, reason: 'capture-revoked' });
    expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith('capture-revoked');
    expect(f.transport.transcribe).not.toHaveBeenCalled();
    expect(f.callbacks.onFinal).not.toHaveBeenCalled();
  });
  it('mantener pulsado no envía por pausas o ruido mientras la persona forma su frase', async () => {
    const f = fixture();
    f.input.hold(true);
    await f.input.start(f.callbacks, true);
    // El módulo Android admite únicamente identificadores UUID de 36 caracteres.
    expect(f.captureId()).toMatch(/^[a-fA-F0-9-]{36}$/);
    f.event(32000, .03);
    f.event(160000, 0);
    f.event(224000, .03);
    expect(f.transport.transcribe).not.toHaveBeenCalled();
    expect(f.capture.stop).not.toHaveBeenCalled();
    expect(f.callbacks.onFinal).not.toHaveBeenCalled();
    await f.input.stop();
    expect(f.callbacks.onFinal).toHaveBeenCalledExactlyOnceWith(['respuesta final']);
  });
  it('un toque escucha hasta que la persona calla: segundo y medio de silencio envía sin «Listo»', async () => {
    const f = fixture();
    await f.input.start(f.callbacks, true);
    f.event(32000, .03);
    // Una pausa corta para pensar no corta la frase.
    f.event(64000, 0);
    expect(f.capture.stop).not.toHaveBeenCalled();
    f.event(80000, 0);
    await vi.waitFor(() => expect(f.callbacks.onFinal).toHaveBeenCalledExactlyOnceWith(['respuesta final']));
    // Tocado a mano no gasta parciales: una sola transcripción al terminar.
    expect(f.transport.transcribe).toHaveBeenCalledOnce();
  });
  it('un toque sin voz espera ocho segundos y avisa que no entendió', async () => {
    const f = fixture();
    await f.input.start(f.callbacks, true);
    f.event(160000, 0);
    expect(f.capture.stop).not.toHaveBeenCalled();
    f.event(256000, 0);
    await vi.waitFor(() => expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith('no-speech'));
    expect(f.transport.transcribe).not.toHaveBeenCalled();
  });
  it('al soltar tras mantener, el silencio vuelve a contar', async () => {
    const f = fixture();
    f.input.hold(true);
    await f.input.start(f.callbacks, true);
    f.event(32000, .03);
    f.event(160000, 0);
    expect(f.capture.stop).not.toHaveBeenCalled();
    f.input.hold(false);
    f.event(192000, 0);
    await vi.waitFor(() => expect(f.callbacks.onFinal).toHaveBeenCalledOnce());
  });
  it('entrega parciales sin ejecutar y solo ejecuta el resultado final una vez', async () => {
    const f = fixture();
    await f.input.start(f.callbacks);
    f.event(96000);
    await vi.waitFor(() => expect(f.callbacks.onPartial).toHaveBeenCalledWith('borrador'));
    expect(f.callbacks.onFinal).not.toHaveBeenCalled();
    await f.input.stop();
    expect(f.callbacks.onFinal).toHaveBeenCalledExactlyOnceWith(['respuesta final']);
    expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith(null);
    await f.input.release();
    expect(f.transport.cancel).not.toHaveBeenCalled();
  });

  it('la final espera a la parcial sin solicitudes simultáneas', async () => {
    const f = fixture();
    let resolve!: (text: string) => void;
    vi.mocked(f.transport.transcribe).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    await f.input.start(f.callbacks);
    f.event(96000);
    await vi.waitFor(() => expect(f.transport.transcribe).toHaveBeenCalledOnce());
    const stopped = f.input.stop();
    await Promise.resolve();
    expect(f.transport.transcribe).toHaveBeenCalledOnce();
    resolve('parcial anterior');
    await stopped;
    expect(f.transport.transcribe).toHaveBeenCalledTimes(2);
    expect(f.callbacks.onFinal).toHaveBeenCalledExactlyOnceWith(['respuesta final']);
  });

  it('cancelar invalida una respuesta tardía y detiene captura/red', async () => {
    const f = fixture();
    let resolve!: (text: string) => void;
    vi.mocked(f.transport.transcribe).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    await f.input.start(f.callbacks);
    f.event(96000);
    await vi.waitFor(() => expect(f.transport.transcribe).toHaveBeenCalledOnce());
    f.input.abort();
    resolve('privado tardío');
    await Promise.resolve(); await Promise.resolve();
    expect(f.callbacks.onPartial).not.toHaveBeenCalled();
    expect(f.callbacks.onFinal).not.toHaveBeenCalled();
    expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith('aborted');
    expect(f.capture.cancel).toHaveBeenCalledWith(f.captureId());
    expect(vi.mocked(f.transport.transcribe).mock.calls[0]?.[4].aborted).toBe(true);
  });

  it('graba sin esperar a la sesión y cierra ambos recursos si se cancela', async () => {
    const f = fixture();
    let resolve!: (value: { id: string }) => void;
    vi.mocked(f.transport.create).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const started = f.input.start(f.callbacks);
    await vi.waitFor(() => expect(f.transport.create).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(f.callbacks.onReady).toHaveBeenCalledOnce());
    expect(f.capture.start).toHaveBeenCalledExactlyOnceWith(f.captureId());
    f.input.abort();
    resolve({ id: 'fixture-id' });
    await started;
    await f.input.release();
    expect(f.capture.cancel).toHaveBeenCalledWith(f.captureId());
    expect(f.transport.cancel).toHaveBeenCalledWith('fixture-id');
  });

  it('envía toda la frase al soltar aunque la sesión de red llegue después', async () => {
    const f = fixture();
    let resolve!: (value: { id: string }) => void;
    vi.mocked(f.transport.create).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const started = f.input.start(f.callbacks, true);
    await vi.waitFor(() => expect(f.callbacks.onReady).toHaveBeenCalledOnce());
    f.event(96000); f.event(160000);
    const stopped = f.input.stop();
    await vi.waitFor(() => expect(f.capture.stop).toHaveBeenCalledWith(f.captureId()));
    expect(f.transport.transcribe).not.toHaveBeenCalled();
    resolve({ id: 'server-id' });
    await started; await stopped;
    expect(f.transport.transcribe).toHaveBeenCalledExactlyOnceWith('server-id', { audio: 'fixture', bytes: 128000 }, 0, true, expect.any(AbortSignal));
    expect(f.callbacks.onFinal).toHaveBeenCalledExactlyOnceWith(['respuesta final']);
  });

  it('una preparación de red fallida retira también la captura ya abierta', async () => {
    const f = fixture();
    vi.mocked(f.transport.create).mockRejectedValue(new Error('network'));
    await f.input.start(f.callbacks, true);
    await f.input.release();
    expect(f.capture.cancel).toHaveBeenCalledWith(f.captureId());
    expect(f.callbacks.onEnd).toHaveBeenCalledOnce();
    expect(f.callbacks.onFinal).not.toHaveBeenCalled();
  });

  it('cancelar antes de iniciar el transporte no abre una captura después', async () => {
    const f = fixture();
    const started = f.input.start(f.callbacks);
    f.input.abort();
    await started;
    expect(f.capture.start).not.toHaveBeenCalled();
    expect(f.transport.create).not.toHaveBeenCalled();
    expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith('aborted');
  });

  it('un nuevo turno espera a retirar una sesión cuya creación estaba en vuelo', async () => {
    const f = fixture();
    let resolve!: (value: { id: string }) => void;
    vi.mocked(f.transport.create).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const first = f.input.start(f.callbacks);
    await vi.waitFor(() => expect(f.transport.create).toHaveBeenCalledOnce());
    f.input.abort();
    const secondCallbacks = { ...f.callbacks, onEnd: vi.fn() };
    const next = f.input.start(secondCallbacks);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(f.transport.create).toHaveBeenCalledOnce();
    resolve({ id: 'retired-id' });
    await first; await next;
    expect(f.transport.cancel).toHaveBeenCalledWith('retired-id');
    expect(f.transport.create).toHaveBeenCalledTimes(2);
    f.input.abort();
  });

  it('no abre otro micro mientras termina un arranque nativo cancelado', async () => {
    const f = fixture();
    let resolve!: () => void;
    vi.mocked(f.capture.start).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const first = f.input.start(f.callbacks);
    await vi.waitFor(() => expect(f.capture.start).toHaveBeenCalledOnce());
    f.input.abort();
    vi.mocked(f.transport.create).mockResolvedValueOnce({ id: 'next-id' });
    const next = f.input.start({ ...f.callbacks, onEnd: vi.fn() });
    await Promise.resolve(); await Promise.resolve();
    expect(f.transport.create).toHaveBeenCalledOnce();
    resolve();
    await first; await next;
    expect(f.capture.cancel).toHaveBeenCalledWith(f.captureId());
    expect(vi.mocked(f.capture.start).mock.lastCall![0]).not.toBe(f.captureId());
    f.input.abort(); await f.input.release();
  });

  it('el silencio no genera solicitudes pagadas ni aprovecha un parcial como final', async () => {
    const f = fixture();
    await f.input.start(f.callbacks);
    f.event(96000, 0);
    await f.input.stop();
    expect(f.transport.transcribe).not.toHaveBeenCalled();
    expect(f.callbacks.onFinal).not.toHaveBeenCalled();
    expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith('no-speech');
  });

  it('reserva la cuarta solicitud para la final aunque siga llegando audio', async () => {
    const f = fixture();
    await f.input.start(f.callbacks);
    for (let i = 1; i <= 3; i++) {
      f.event(i * 96000);
      await vi.waitFor(() => expect(f.transport.transcribe).toHaveBeenCalledTimes(i));
      await vi.waitFor(() => expect(f.callbacks.onPartial).toHaveBeenCalledTimes(i));
    }
    f.event(384000); f.event(480000);
    await Promise.resolve();
    expect(f.transport.transcribe).toHaveBeenCalledTimes(3);
    await f.input.stop(); await f.input.release();
    expect(f.transport.transcribe).toHaveBeenCalledTimes(4);
    expect(vi.mocked(f.transport.transcribe).mock.calls[3]?.slice(2, 4)).toEqual([3, true]);
  });

  it('terminar sin voz cierra la captura aunque la sesión siga preparándose', async () => {
    const f = fixture();
    let resolve!: (value: { id: string }) => void;
    vi.mocked(f.transport.create).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const started = f.input.start(f.callbacks);
    await vi.waitFor(() => expect(f.transport.create).toHaveBeenCalledOnce());
    await f.input.stop();
    expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith('no-speech');
    resolve({ id: 'fixture-id' });
    await started; await f.input.release();
    expect(f.capture.stop).toHaveBeenCalledWith(f.captureId());
    expect(f.transport.cancel).toHaveBeenCalledWith('fixture-id');
  });

  it('no entrega el micro a hey u otro turno si el capturador no confirma cierre', async () => {
    const f = fixture();
    await f.input.start(f.callbacks);
    vi.mocked(f.capture.cancel).mockRejectedValue(new Error('capture-stopping'));
    f.input.abort();
    await expect(f.input.release()).resolves.toBe(false);
    const nextEnd = vi.fn();
    await f.input.start({ ...f.callbacks, onEnd: nextEnd });
    expect(f.transport.create).toHaveBeenCalledOnce();
    expect(nextEnd).toHaveBeenCalledExactlyOnceWith('busy');
    vi.mocked(f.capture.cancel).mockResolvedValue(undefined);
    await expect(f.input.release()).resolves.toBe(true);
  });
});


it('un cierre nativo por background no se presenta como fallo del micro', async () => {
  const f = fixture();
  await f.input.start(f.callbacks);
  f.nativeEvent({ id: f.captureId(), active: false, bytes: 0, rms: 0, reason: 'cancelled' });
  expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith('aborted');
  expect(f.callbacks.onFinal).not.toHaveBeenCalled();
  await f.input.release();
});

it('un fallo de captura no dice que falló la red', async () => {
  const f = fixture();
  vi.mocked(f.capture.start).mockRejectedValue(new Error('capture-permission-required'));
  await f.input.start(f.callbacks);
  expect(f.callbacks.onEnd).toHaveBeenCalledExactlyOnceWith('not-allowed');
  await f.input.release();
});
