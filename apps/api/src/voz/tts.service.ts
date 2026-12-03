import { createHash } from 'node:crypto';
import type { VoicePersona } from '@mundoazul/shared';
import { Readable } from 'node:stream';
import { BadGatewayException, HttpException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PerUserLimit } from '../common/per-user-limit.js';
import { AudioCache } from './audio-cache.js';
import { MAX_AUDIO_BYTES, type Synthesize, type SynthesizeStream, UpstreamError } from './fish-audio.js';
import { GenerationBudget } from './generation-budget.js';

/*
 * Texto → voz, reutilizable por cualquier parte de la API. En orden:
 * 1. límite por persona, 2. caché en disco, 3. un mismo texto pedido a la vez
 * se genera una sola vez, 4. cola acotada hacia Fish Audio (pocas llamadas a la
 * vez; si la cola está llena responde 503 al instante y la app usa la voz del
 * celular), 5. tiempo máximo por llamada.
 */

export interface TtsOptions {
  model: string;
  voiceId: string;
  voices?: Partial<Record<VoicePersona, string>>;
  cacheDir: string;
  cacheMaxBytes: number;
  /** Llamadas simultáneas a Fish Audio. */
  maxConcurrent?: number;
  /** Pedidos que pueden esperar turno; más allá, 503 inmediato. */
  maxWaiting?: number;
  /** Cuánto puede esperar turno un pedido. */
  waitMs?: number;
  /** Tiempo acumulado esperando a Fish, sin contar contrapresión del cliente. */
  upstreamTimeoutMs?: number;
  /** Entrega completa, incluidas las pausas de un cliente lento. */
  deliveryTimeoutMs?: number;
  /** Pedidos por persona cada 10 minutos. */
  perUserMax?: number;
}

const BUSY = 'Estoy hablando con muchas personas a la vez. Intenta en un momento.';

/** Semáforo con cola de espera acotada y con tiempo máximo de espera. */
export class Slots {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly max: number,
    private readonly maxWaiting: number,
    private readonly waitMs: number,
  ) {}

  get running(): number {
    return this.active;
  }

  get queued(): number {
    return this.waiting.length;
  }

  /** Devuelve la función que libera el turno (llamarla una vez, en finally). */
  async acquire(signal?: AbortSignal): Promise<() => void> {
    signal?.throwIfAborted();
    if (this.active < this.max) {
      this.active += 1;
      return this.releaser();
    }
    if (this.waiting.length >= this.maxWaiting) throw new ServiceUnavailableException(BUSY);
    await new Promise<void>((resolve, reject) => {
      const wake = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        resolve();
      };
      const remove = () => {
        const index = this.waiting.indexOf(wake);
        if (index >= 0) this.waiting.splice(index, 1);
        signal?.removeEventListener('abort', abort);
        clearTimeout(timer);
      };
      const abort = () => { remove(); reject(signal?.reason); };
      const timer = setTimeout(() => {
        remove();
        reject(new ServiceUnavailableException(BUSY));
      }, this.waitMs);
      this.waiting.push(wake);
      signal?.addEventListener('abort', abort, { once: true });
    });
    return this.releaser(); // el turno pasa directo de quien terminó a quien esperaba
  }

  private releaser() {
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const next = this.waiting.shift();
      if (next) next();
      else this.active -= 1;
    };
  }
}

/** Mismo texto con espacios distintos → mismo audio. */
export function normalizeSpeech(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export class TtsService {
  private readonly logger = new Logger('Voz');
  private readonly cache: AudioCache;
  private readonly slots: Slots;
  private readonly limit: PerUserLimit;
  private readonly inflight = new Map<string, Promise<Buffer>>();
  private readonly streamingUsers = new Set<string>();
  private readonly upstream: Synthesize | null;

  /** Sin upstream (no hay clave) la voz responde 503 y la app usa la voz del celular. */
  constructor(
    private readonly options: TtsOptions,
    upstream: Synthesize | null,
    private readonly streamUpstream: SynthesizeStream | null = null,
  ) {
    this.upstream = upstream;
    this.cache = new AudioCache(options.cacheDir, options.cacheMaxBytes);
    this.slots = new Slots(options.maxConcurrent ?? 3, options.maxWaiting ?? 24, options.waitMs ?? 10_000);
    this.limit = new PerUserLimit(options.perUserMax ?? 150, 600_000, 'Hablé mucho seguido. Descansemos un ratito y seguimos.');
  }

  get available(): boolean {
    return this.upstream !== null;
  }

  get streamingAvailable(): boolean {
    return this.streamUpstream !== null;
  }

  /** El cliente elige un perfil publicado, nunca un ID arbitrario de Fish. */
  resolveVoice(voice: VoicePersona = 'predeterminada'): string {
    const id = voice === 'predeterminada' ? this.options.voiceId : this.options.voices?.[voice];
    if (!id) throw new ServiceUnavailableException('Esta voz no está disponible ahora. Puedes usar la voz del celular.');
    return id;
  }

  /** El primer chunk sale antes del resto; el caché se confirma solo al terminar. */
  async stream(userId: string, text: string, signal: AbortSignal, voice: VoicePersona = 'predeterminada',
    configured?: { stream: SynthesizeStream; voiceId: string; cacheNamespace: string }): Promise<Readable> {
    const upstream = configured?.stream ?? this.streamUpstream;
    if (!upstream) throw new ServiceUnavailableException('La voz no está disponible ahora.');
    signal.throwIfAborted();
    const voiceId = configured?.voiceId ?? this.resolveVoice(voice);
    this.limit.hit(userId);
    const clean = normalizeSpeech(text);
    const key = this.key(clean, voiceId, configured?.cacheNamespace);
    const cached = await this.cache.get(key);
    if (cached) return Readable.from([cached], { objectMode: false, signal });
    if (this.streamingUsers.has(userId)) throw new ServiceUnavailableException('Ya estoy hablando contigo. Espera a que termine.');
    this.streamingUsers.add(userId);
    try {
      return await this.generateStream((text, abort) => upstream(text, abort, voiceId), clean, key, signal, () => this.streamingUsers.delete(userId));
    } catch (e) {
      this.streamingUsers.delete(userId);
      throw e;
    }
  }

  private async generateStream(upstream: SynthesizeStream, clean: string, key: string, signal: AbortSignal, releaseUser: () => void): Promise<Readable> {
    const local = new AbortController();
    const abort = AbortSignal.any([signal, local.signal, AbortSignal.timeout(this.options.deliveryTimeoutMs ?? 120_000)]);
    const budget = new GenerationBudget(abort, this.options.upstreamTimeoutMs ?? 20_000);
    let release = () => {};
    let iterator: AsyncIterator<Uint8Array> | undefined;
    let disposed = false;
    let detach = () => {};
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      detach();
      local.abort();
      release();
      releaseUser();
      void iterator?.return?.().catch(() => {});
    };
    try {
      release = await this.slots.acquire(abort);
      const source = (await budget.run(() => upstream(clean, budget.signal)))[Symbol.asyncIterator]();
      iterator = source;
      let first = await budget.run(() => source.next());
      while (!first.done && first.value.byteLength === 0) first = await budget.run(() => source.next());
      abort.throwIfAborted();
      if (first.done || first.value.byteLength > MAX_AUDIO_BYTES) throw new UpstreamError(first.done ? 204 : 413);
      const parts: Uint8Array[] = [];
      let size = 0;
      const cache = this.cache;
      const logger = this.logger;
      const initial = first.value;
      const output = Readable.from((async function* () {
        try {
          let part: IteratorResult<Uint8Array> = { done: false, value: initial };
          while (!part.done) {
            abort.throwIfAborted();
            size += part.value.byteLength;
            // El adaptador Fish y este contrato protegen también a futuros proveedores.
            if (size > MAX_AUDIO_BYTES) throw new UpstreamError(413);
            parts.push(part.value);
            yield part.value;
            part = await budget.run(() => source.next());
          }
          abort.throwIfAborted();
          // Este Buffer es para persistir después de enviar, nunca para retrasar la reproducción.
          await cache.put(key, Buffer.concat(parts)).catch(() => logger.warn('No se pudo guardar el audio completo en caché.'));
        } finally {
          dispose();
        }
      })(), { objectMode: false, highWaterMark: 64 * 1024 });
      const cancel = () => output.destroy(new Error('Reproducción cancelada.'));
      abort.addEventListener('abort', cancel, { once: true });
      detach = () => abort.removeEventListener('abort', cancel);
      output.once('close', dispose);
      return output;
    } catch (e) {
      dispose();
      if (e instanceof HttpException) throw e;
      throw new BadGatewayException('No pude hablar ahora. Intenta otra vez.');
    }
  }

  /** MP3 del texto dicho con la voz de MundoAzul. */
  async speak(userId: string, text: string, voice: VoicePersona = 'predeterminada'): Promise<Buffer> {
    if (!this.upstream) throw new ServiceUnavailableException('La voz no está disponible ahora.');
    const voiceId = this.resolveVoice(voice);
    this.limit.hit(userId);
    const clean = normalizeSpeech(text);
    const key = this.key(clean, voiceId);

    const cached = await this.cache.get(key);
    if (cached) return cached;

    // Después del await: buscar y registrar es síncrono, así que no hay carrera.
    let pending = this.inflight.get(key);
    if (!pending) {
      pending = this.generate((text, signal) => this.upstream!(text, signal, voiceId), key, clean).finally(() => this.inflight.delete(key));
      this.inflight.set(key, pending);
    }
    return pending;
  }

  private key(text: string, voiceId: string, namespace = this.options.model) {
    return createHash('sha256').update(`${namespace}\n${voiceId}\n${text}`).digest('hex');
  }

  private async generate(upstream: Synthesize, key: string, text: string): Promise<Buffer> {
    const release = await this.slots.acquire();
    const started = Date.now();
    try {
      const audio = await upstream(text, AbortSignal.timeout(this.options.upstreamTimeoutMs ?? 20_000));
      // Solo largos y tiempos: el texto puede tener datos personales.
      this.logger.log(`audio listo (${text.length} caracteres, ${Math.round(audio.length / 1024)} KB, ${Date.now() - started} ms)`);
      // Se guarda antes de soltar el pedido en curso: así nadie lo genera dos veces.
      await this.cache.put(key, audio).catch((e: unknown) => this.logger.warn(`no se pudo guardar en el caché: ${e instanceof Error ? e.name : 'error'}`));
      return audio;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      const why = e instanceof UpstreamError ? `HTTP ${e.status}` : e instanceof Error ? e.name : 'error';
      this.logger.warn(`Fish Audio falló (${why}, ${Date.now() - started} ms)`);
      throw new BadGatewayException('No pude hablar ahora. Intenta otra vez.');
    } finally {
      release();
    }
  }
}
