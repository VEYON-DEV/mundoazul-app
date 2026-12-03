import { Platform } from 'react-native';
import { Recognition } from './native';
import { MicPermissions } from './mic-permissions';
export type { MicPermission } from './mic-permissions';

/*
 * Reconocimiento de voz (voz → texto) con expo-speech-recognition. Una sola
 * sesión a la vez: si se pide otra, la actual se corta y la nueva arranca
 * cuando el sistema confirma el fin (empezar antes da "ocupado" en Android).
 */

/** Español del Perú; si el celular no lo tiene, el latinoamericano y luego el de España. */
const LANGS = ['es-PE', 'es-419', 'es-US', 'es-ES'];

export interface ListenSession {
  /** true: escucha larga para la palabra que despierta; false: una sola frase. */
  continuous: boolean;
  /** La palabra de activación nunca envía ambiente a un reconocedor remoto. */
  localOnly?: boolean;
  onReady?: () => void;
  /** Palabras que se esperan (el reconocedor acierta más con ellas). */
  hints: string[];
  onPartial: (text: string) => void;
  /** Frase terminada, con sus alternativas (la más probable primero). */
  onFinal: (alternatives: string[]) => void;
  /** Siempre se llama una vez al terminar, con el código de error si lo hubo. */
  onEnd: (error: string | null) => void;
}

export class Recognizer {
  private current: ListenSession | null = null;
  private queued: ListenSession | null = null;
  private error: string | null = null;
  private locales: string[] = [];
  private localeIndex = 0;
  private preferredLang: string | null = null;
  private retryWithoutOnDevice = false;
  private onDevice: boolean | null = null;
  private bound = false;
  private aborting = false;
  private awaitingEnd = false;
  private recoveryEpoch = 0;
  private recovering = false;
  private abortTimer: ReturnType<typeof setTimeout> | null = null;
  private localeReady: Promise<void> | null = null;
  private localLang: string | null = null;
  private idleWait: Promise<boolean> | null = null;
  private idleResolve: ((idle: boolean) => void) | null = null;
  private readonly permissions = new MicPermissions();

  get requestingPermission(): boolean { return this.permissions.requesting; }

  /** Este celular (o navegador) puede pasar voz a texto. */
  get available(): boolean {
    try {
      return Boolean(Recognition?.isRecognitionAvailable());
    } catch {
      return false;
    }
  }

  /** Escucha larga sin reiniciar a cada rato (Android 13+ e iOS). En Android viejo cada reinicio suena. */
  get continuousSupported(): boolean {
    return Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 33);
  }

  get localAvailable(): boolean {
    try { return this.continuousSupported && Boolean(Recognition?.supportsOnDeviceRecognition()); }
    catch { return false; }
  }

  prepare(): Promise<void> {
    this.localeReady ??= (async () => {
      if (!Recognition || !this.localAvailable || Platform.OS !== 'android') return;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        const locales = await Promise.race([
          Recognition.getSupportedLocales({}),
          new Promise<null>((resolve) => { timeout = setTimeout(() => resolve(null), 2000); }),
        ]);
        this.localLang = locales?.installedLocales.find((l) => /^es(?:-|$)/i.test(l)) ?? null;
      } catch { /* El arranque local fallará de forma visible si no hay modelo. */ }
      finally { if (timeout) clearTimeout(timeout); }
    })();
    return this.localeReady;
  }

  permission(ask: boolean) { return this.permissions.check(ask); }

  /** No abrir otra captura hasta que Android confirme el cierre de esta. */
  release(): Promise<boolean> {
    this.abort(true);
    if (!this.current) return this.awaitingEnd ? this.recover().then(() => !this.awaitingEnd) : Promise.resolve(true);
    this.idleWait ??= new Promise((resolve) => { this.idleResolve = resolve; });
    return this.idleWait;
  }

  start(session: ListenSession): void {
    if (!Recognition) return session.onEnd('unavailable');
    if (this.awaitingEnd) {
      this.queued?.onEnd('aborted');
      this.queued = session;
      void this.recover();
      return;
    }
    this.bind();
    if (!this.current) return this.begin(session);
    this.queued?.onEnd('aborted');
    this.queued = session;
    this.abort();
  }

  /** Termina la frase y entrega el resultado final. */
  stop(): void {
    try {
      Recognition?.stop();
    } catch {
      this.finish('client');
    }
  }

  /** Corta sin resultado. Con all, también descarta la sesión que esperaba turno. */
  abort(all = false): void {
    if (all) this.recoveryEpoch += 1;
    if (all && this.queued) {
      const queued = this.queued;
      this.queued = null;
      queued.onEnd('aborted');
    }
    if (!this.current) return;
    this.aborting = true;
    this.error = 'aborted';
    try {
      Recognition?.abort();
    } catch {
      // se cierra igual con el temporizador
    }
    // Si el sistema nunca confirma el fin, no quedarse colgado.
    this.abortTimer ??= setTimeout(() => {
      // Sin confirmación nativa no entregar eventos antiguos a una sesión nueva.
      this.awaitingEnd = true;
      const queued = this.queued;
      this.queued = null;
      queued?.onEnd('busy');
      this.finish('aborted');
    }, 1500);
  }

  private begin(session: ListenSession) {
    this.locales = session.localOnly && this.localLang
      ? [this.localLang]
      : [...new Set([...(this.preferredLang ? [this.preferredLang] : []), ...LANGS])];
    this.localeIndex = 0;
    this.retryWithoutOnDevice = false;
    this.beginAttempt(session);
  }

  private beginAttempt(session: ListenSession) {
    this.current = session;
    this.aborting = false;
    this.error = null;
    const continuous = session.continuous && this.continuousSupported;
    if (session.localOnly && !this.localAvailable) return this.finish('on-device-unavailable');
    try {
      // Escucha larga: si se puede, en el propio celular (el audio no sale a internet).
      if (continuous) this.onDevice ??= Recognition!.supportsOnDeviceRecognition();
      Recognition!.start({
        lang: this.locales[this.localeIndex],
        interimResults: true,
        maxAlternatives: 3,
        continuous,
        requiresOnDeviceRecognition: Boolean(session.localOnly) || (continuous && Boolean(this.onDevice)),
        contextualStrings: session.hints.slice(0, 40),
        addsPunctuation: false,
      });
    } catch {
      this.finish('client');
    }
  }

  /** Si se perdió end, solo la confirmación nativa de inactividad permite reusar el capturador. */
  private async recover() {
    if (this.recovering) return;
    this.recovering = true;
    const epoch = this.recoveryEpoch;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let inactive = false;
    try {
      inactive = await Promise.race([
        Recognition!.getStateAsync().then((state) => state === 'inactive'),
        new Promise<false>((resolve) => { timeout = setTimeout(() => resolve(false), 500); }),
      ]);
    } catch { /* Sin prueba de cierre se conserva la cuarentena. */ }
    finally { if (timeout) clearTimeout(timeout); }
    if (epoch === this.recoveryEpoch && this.awaitingEnd) {
      const next = this.queued;
      this.queued = null;
      if (inactive) {
        this.awaitingEnd = false;
        if (next) this.begin(next);
      } else next?.onEnd('busy');
    }
    this.recovering = false;
    if (this.awaitingEnd && this.queued) void this.recover();
  }

  private bind() {
    if (this.bound || !Recognition) return;
    this.bound = true;
    Recognition.addListener('start', () => { if (!this.aborting) this.current?.onReady?.(); });
    Recognition.addListener('result', (e) => {
      const alternatives = e.results.map((r) => r.transcript.trim()).filter(Boolean);
      if (!this.current || this.aborting || alternatives.length === 0) return;
      if (!this.current.localOnly) this.preferredLang = this.locales[this.localeIndex] ?? null;
      if (e.isFinal) this.current.onFinal(alternatives);
      else this.current.onPartial(alternatives[0]!);
    });
    Recognition.addListener('error', (e) => {
      this.error = e.error;
      if (e.error === 'language-not-supported') {
        // La activación local nunca cambia a nube. Se reintenta solo después de end.
        this.retryWithoutOnDevice = Boolean(this.onDevice && this.current?.continuous && !this.current.localOnly);
        if (this.retryWithoutOnDevice) this.onDevice = false;
      }
    });
    Recognition.addListener('end', () => {
      this.recoveryEpoch += 1;
      this.awaitingEnd = false;
      if (this.current && !this.aborting && this.error === 'language-not-supported') {
        if (this.retryWithoutOnDevice) {
          this.retryWithoutOnDevice = false;
          return this.beginAttempt(this.current);
        }
        if (this.localeIndex + 1 < this.locales.length) {
          this.localeIndex += 1;
          return this.beginAttempt(this.current);
        }
      }
      this.finish(this.error);
    });
  }

  private finish(error: string | null) {
    if (this.abortTimer) clearTimeout(this.abortTimer);
    this.abortTimer = null;
    const ended = this.current;
    this.current = null;
    this.idleResolve?.(!this.awaitingEnd);
    this.idleResolve = null;
    this.idleWait = null;
    ended?.onEnd(error);
    const next = this.queued;
    this.queued = null;
    if (next) this.begin(next);
  }
}

export const recognizer = new Recognizer();
