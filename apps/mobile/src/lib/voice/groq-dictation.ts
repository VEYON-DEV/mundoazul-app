import { dictationError } from './dictation-error';
import type { CaptureEvent, PcmCapture, PcmSnapshot } from '../../../modules/voice-capture';

export interface TranscriptionTransport {
  create(): Promise<{ id: string }>;
  transcribe(id: string, pcm: PcmSnapshot, sequence: number, final: boolean, signal: AbortSignal): Promise<string>;
  cancel(id: string): Promise<void>;
}
interface Callbacks {
  onReady?: () => void;
  onSpeechEnd?: () => void;
  onPartial: (text: string) => void;
  onFinal: (alternatives: string[]) => void;
  onEnd: (error: string | null) => void;
}
interface Turn {
  captureId: string;
  manual: boolean;
  callbacks: Callbacks;
  id: string | null;
  serverClosed: boolean;
  signal: AbortController;
  subscription: { remove(): void };
  deadline: ReturnType<typeof setTimeout> | null;
  heard: boolean;
  lastVoice: number;
  nextPartial: number;
  partials: number;
  sequence: number;
  inflight: Promise<void> | null;
  finishing: Promise<void> | null;
  creating: Promise<{ id: string }> | null;
  capturing: Promise<void> | null;
}

/** Bytes de PCM 16 kHz mono por segundo. */
const SECOND = 32000;
/** Activado por nombre: sin voz en 5 s se cierra en calma; tras hablar, 1,2 s de silencio envían. */
const AUTO = { quiet: 5 * SECOND, pause: 1.2 * SECOND };
/** Tocado a mano: más tiempo para empezar y un poco más para pausar; mantener presionado nunca corta solo. */
const TAPPED = { quiet: 8 * SECOND, pause: 1.5 * SECOND };

/** El proveedor solo recibe un turno activado. Los parciales nunca ejecutan acciones. */
export class GroqDictation {
  private current: Turn | null = null;
  /** El dedo sigue sobre el botón: el turno termina al soltarlo, no por una pausa. */
  private holding = false;
  private cleaning: Promise<unknown> = Promise.resolve();
  private capturePending: string | null = null;
  constructor(private readonly capture: PcmCapture | null, private readonly transport: TranscriptionTransport,
    private readonly captureId: () => string) {}
  get available() { return this.capture !== null; }

  async start(callbacks: Callbacks, manual = false): Promise<void> {
    this.abort();
    if (!this.capture) return callbacks.onEnd('unavailable');
    const turn: Turn = { captureId: this.captureId(), manual, callbacks, id: null, serverClosed: false, signal: new AbortController(),
      subscription: { remove() {} }, deadline: null, heard: false, lastVoice: 0,
      nextPartial: 96000, partials: 0, sequence: 0, inflight: null, finishing: null, creating: null, capturing: null };
    this.current = turn;
    const idle = await this.prepareCapture();
    if (this.current !== turn) return;
    if (!idle) { this.end(turn, 'busy'); return; }
    turn.subscription = this.capture.addListener('capture', (event) => this.event(turn, event));
    try {
      // La grabación local no espera una ida y vuelta de red. El identificador
      // del capturador es independiente de la sesión autenticada del servidor.
      turn.creating = this.transport.create();
      const serverReady = turn.creating.then(({ id }) => { turn.id = id; }, (error) => {
        this.end(turn, dictationError(error, 'transport'));
      });
      this.capturePending = turn.captureId;
      turn.capturing = this.capture.start(turn.captureId);
      await turn.capturing;
      if (this.current !== turn) return;
      turn.deadline = setTimeout(() => { void this.stop(); }, 15_500);
      callbacks.onReady?.();
      await serverReady;
    } catch (error) { this.end(turn, dictationError(error, 'capture')); }
  }

  stop(): Promise<void> {
    const turn = this.current;
    if (!turn) return Promise.resolve();
    turn.finishing ??= this.finalize(turn);
    return turn.finishing;
  }

  abort(): void { if (this.current) this.end(this.current, 'aborted'); }
  /** Mantener presionado (true) espera a soltar; al soltar o con un toque, el silencio vuelve a enviar. */
  hold(on: boolean): void { this.holding = on; }
  async release(): Promise<boolean> { this.abort(); return this.prepareCapture(); }

  private event(turn: Turn, event: CaptureEvent) {
    if (this.current !== turn || event.id !== turn.captureId || turn.finishing) return;
    if (!event.active) {
      if (event.reason === 'limit') void this.stop();
      else if (event.reason === 'cancelled') this.end(turn, 'aborted');
      else if (event.reason === 'capture-revoked') this.end(turn, 'capture-revoked');
      else this.end(turn, 'audio-capture');
      return;
    }
    if (event.rms >= 0.012) { turn.heard = true; turn.lastVoice = event.bytes; }
    // Un toque escucha hasta que la persona calla: no hace falta tocar «Listo».
    const end = turn.manual ? TAPPED : AUTO;
    if ((!turn.manual || !this.holding) && ((!turn.heard && event.bytes >= end.quiet) || (turn.heard && event.bytes - turn.lastVoice >= end.pause))) {
      void this.stop(); return;
    }
    // Mantener/tocar envía una sola transcripción al terminar. Una parcial en
    // vuelo no debe retrasar el envío final ni consumir solicitudes adicionales.
    if (!turn.manual && turn.id && turn.heard && event.bytes >= turn.nextPartial && turn.partials < 3 && !turn.inflight) {
      turn.nextPartial = event.bytes + 96000;
      turn.partials += 1;
      turn.inflight = this.partial(turn).finally(() => { turn.inflight = null; });
    }
  }

  private async partial(turn: Turn) {
    try {
      const snapshot = await this.capture!.snapshot(turn.captureId);
      if (this.current !== turn || turn.finishing) return;
      const text = await this.transport.transcribe(turn.id!, snapshot, turn.sequence++, false, turn.signal.signal);
      if (this.current === turn && !turn.finishing && text) turn.callbacks.onPartial(text);
    } catch { /* Una parcial fallida no se convierte en instrucción; la final puede recuperarse. */ }
  }

  private async finalize(turn: Turn) {
    if (!turn.capturing) { this.end(turn, 'no-speech'); return; }
    let source: 'capture' | 'transport' = 'capture';
    try {
      if (turn.heard) turn.callbacks.onSpeechEnd?.();
      await turn.capturing;
      if (this.current !== turn) return;
      const snapshot = await this.capture!.stop(turn.captureId);
      if (this.capturePending === turn.captureId) this.capturePending = null;
      await turn.inflight;
      if (this.current !== turn) return;
      if (!turn.heard || snapshot.bytes < 3200) { this.end(turn, 'no-speech'); return; }
      source = 'transport';
      if (!turn.id && turn.creating) turn.id = (await turn.creating).id;
      if (this.current !== turn || !turn.id) return;
      const text = await this.transport.transcribe(turn.id, snapshot, turn.sequence++, true, turn.signal.signal);
      turn.serverClosed = true;
      if (this.current !== turn) return;
      if (text) turn.callbacks.onFinal([text]);
      this.end(turn, text ? null : 'no-speech');
    } catch (error) { this.end(turn, dictationError(error, source)); }
  }

  private end(turn: Turn, error: string | null) {
    if (this.current !== turn) return;
    this.current = null;
    if (turn.deadline) clearTimeout(turn.deadline);
    turn.subscription.remove();
    turn.signal.abort();
    this.cleaning = Promise.allSettled([this.cleaning, this.retire(turn)]);
    turn.callbacks.onEnd(error);
  }

  private async retire(turn: Turn) {
    // Un arranque nativo tardío también debe cerrarse antes de admitir el siguiente.
    await Promise.allSettled([turn.capturing]);
    const captureClosed = this.closeCapture(turn.captureId);
    const serverClosed = (async () => {
      const id = turn.id ?? (await turn.creating)?.id;
      if (id && !turn.serverClosed) await this.transport.cancel(id);
    })();
    await Promise.allSettled([captureClosed, serverClosed]);
  }

  private async closeCapture(id: string) {
    await this.capture?.cancel(id);
    if (this.capturePending === id) this.capturePending = null;
  }

  private async prepareCapture(): Promise<boolean> {
    await this.cleaning;
    if (this.capturePending) {
      try { await this.closeCapture(this.capturePending); } catch { return false; }
    }
    return this.capturePending === null;
  }
}
