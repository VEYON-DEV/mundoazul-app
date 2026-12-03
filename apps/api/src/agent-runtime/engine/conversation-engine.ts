import { screenMessages } from './screen-image.js';
import type { LanguageImage } from './model.js';
import type pg from 'pg';
import { randomUUID } from 'node:crypto';
import { CAMERA_SCREEN, type AgentEvent, type AgentRuntimeSnapshot, type AgentTurnRequest, type AssistantEvent, type AssistantRequest } from '@mundoazul/shared';
import type { AgentIdentity, AgentTurn, PlaybackReceipt } from '../conversation/ports.js';
import type { AgentConversationStore } from '../postgres/conversations.js';
import { COMPANION_START_TURN } from '../conversation/companion-start.js';
import type { AgentRuntimeStore } from '../postgres/runtime-configuration.js';
import type { AgentActivityStore } from '../postgres/activity.js';
import type { AgentAttemptStore } from '../postgres/attempts.js';
import type { AgentMemoryStore } from '../postgres/memory.js';
import type { AgentJobStore } from '../postgres/jobs.js';
import type { AgentJobRunner } from '../jobs/runner.js';
import type { AgentModelFactory } from '../providers/model-factory.js';
import { AgentTurnLifecycle } from '../postgres/turn-lifecycle.js';
import { AgentTrace } from '../postgres/trace.js';
import { paidAgentStep } from '../providers/paid-step.js';
import { BoundedChannel } from './bounded-channel.js';
import { runAgentTurn } from './agent.js';
import { EditorialCache, TurnGuides } from './guides.js';
import { StepFailure } from './model.js';
import { createAgentTools,availableToolGuides } from './tools.js';
import { prepareTurnContext, includedContextEvents } from './turn-context.js';
import { placeOf } from './place.js';
import { PerUserLimit } from '../../common/per-user-limit.js';
import { AgentDeliveryStore, type PendingAgentEvent } from '../postgres/deliveries.js';
import type { AgentPersonalDomain } from '../../personalization/agent-domain.js';
import { AgentViewActions } from '../postgres/view-actions.js';
import { AgentScreenHints,AgentScreenScope } from './screen-guidance.js';
import { AgentAppOpens,appOpenTool } from './app-launch.js';
import { SCREEN_IMAGE_REJECTED,screenUnavailableNote } from './screen-status.js';
import { prepareTurnCamera, type TurnCameraFrame } from './camera-tool.js';
import { decodeTurnPhoto } from './turn-photo.js';

interface Components {
  pool: pg.Pool; conversations: AgentConversationStore; runtime: AgentRuntimeStore; activity: AgentActivityStore;
  attempts: AgentAttemptStore; memory: AgentMemoryStore; jobs: AgentJobStore; runner: Pick<AgentJobRunner, 'wake' | 'cancel'>; models: Pick<AgentModelFactory, 'create'>;
  personal?:AgentPersonalDomain;
}
interface ActiveTurn {
  identity: AgentIdentity; turn: AgentTurn; clientId: string; abort: AbortController; text: string;
  persist(): Promise<void>; settled: Promise<void>;
}
interface TurnMode { internal?: PendingAgentEvent; legacy?: true; camera?: TurnCameraFrame }
type ConversationRequest = Omit<AgentTurnRequest, 'cameraFrame'>;
export type AgentGameContext = (userId: string) => Promise<string>;

/** One canonical thread, interruptible output and bounded producers. Provider work never owns a SQL transaction. */
export class AgentConversationEngine {
  private readonly active = new Map<string, ActiveTurn>();
  private readonly admissions = new Map<string, Promise<void>>();
  private readonly cache = new EditorialCache();
  private readonly lifecycle: AgentTurnLifecycle;
  private readonly deliveries: AgentDeliveryStore;
  private readonly views:AgentViewActions;
  private readonly screens:AgentScreenHints;
  private readonly apps:AgentAppOpens;
  private closing = false;
  private readonly limit = new PerUserLimit(40, 600000, 'Conversemos en un momento.');
  constructor(private readonly components: Components, private readonly gameContext: AgentGameContext,
    private readonly onError: (code: string) => void) {
    this.lifecycle = new AgentTurnLifecycle(components.pool); this.deliveries = new AgentDeliveryStore(components.pool);
    this.views=new AgentViewActions(components.pool);
    this.screens=new AgentScreenHints(components.conversations);
    this.apps=new AgentAppOpens(components.conversations);
  }
  screenReceipt(identity:AgentIdentity,id:string,body:unknown){return this.screens.receipt(identity,id,body);}
  appReceipt(identity:AgentIdentity,id:string,body:unknown){return this.apps.receipt(identity,id,body);}

  started(identity: AgentIdentity, turnId: string): Promise<void> {
    return this.lifecycle.started(identity, turnId);
  }

  audioOutput(identity: AgentIdentity, turnId: string, observation: { at: Date; firstAudioMs: number }): Promise<void> {
    return this.lifecycle.audioOutput(identity, turnId, observation);
  }

  stream(identity: AgentIdentity, { cameraFrame, ...request }: AgentTurnRequest, external: AbortSignal): AsyncGenerator<AgentEvent> {
    if (cameraFrame === undefined) return this.run(identity, request, external);
    const { width, height } = cameraFrame;
    return this.run(identity, request, external, { camera: { image: decodeTurnPhoto(cameraFrame), width, height } });
  }
  async *streamLegacy(identity: AgentIdentity, request: AssistantRequest, external: AbortSignal): AsyncGenerator<AssistantEvent> {
    const text = request.interruption ? request.text.replace(/^\[INTERRUPCIÓN\]\s*/, '') : request.text;
    const input: AgentTurnRequest = { clientTurnId: randomUUID(), text,
      surface: request.screen?.startsWith('companion:') ? 'companion' : 'app', ...(request.screen ? { screen: request.screen } : {}) };
    // Old APKs cannot provide a stable request id or a playback receipt. Their client history is never authority.
    for await (const event of this.run(identity, input, external, { legacy: true })) if (event.type !== 'turn'&&event.type!=='screen_hint'&&event.type!=='app_open') yield event;
  }
  async *reenter(identity: AgentIdentity, external: AbortSignal): AsyncGenerator<AgentEvent> {
    const event = await this.deliveries.next(identity);
    if (!event) { yield { type: 'done' }; return; }
    yield* this.run(identity, { text: '', clientTurnId: event.receiptId, surface: 'app' }, external, { internal: event });
  }
  private async *run(identity: AgentIdentity, request: ConversationRequest, external: AbortSignal,
    mode: TurnMode = {}): AsyncGenerator<AgentEvent> {
    const internal = mode.internal;
    if (this.closing || this.active.size + this.admissions.size >= 8) throw new Error('agent_busy');
    this.limit.hit(identity.userId);
    let release!: () => void;
    const previous = this.admissions.get(identity.userId);
    const gate = new Promise<void>(resolve => { release = resolve; });
    this.admissions.set(identity.userId, gate);
    let state: ActiveTurn | undefined;
    let runtime: AgentRuntimeSnapshot | undefined;
    let turn: AgentTurn;
    // Lo que se vio (o por qué no) es solo de este envío: no entra al turno guardado ni a su huella.
    const {observation,screenUnavailable:_reason,screenDetail:_detail,...baseRequest}=request;
    const admission={...baseRequest,...(observation?{ephemeralScreen:true}:{})};
    try {
      await previous;
      external.throwIfAborted();
      const old = [...this.active.values()].find(item => item.identity.userId === identity.userId);
      const replay = internal ? null : await this.components.conversations.lookup(identity, admission);
      if (!internal && !replay && old?.identity.sessionId === identity.sessionId) {
        old.abort.abort(new StepFailure('cancelled')); await old.persist();
      }
      turn = replay ?? (internal ? await this.deliveries.begin(identity, internal) : await this.components.conversations.begin(identity, admission));
      if (turn.created) {
        if (old && old.turn.id !== turn.id) {
          old.abort.abort(new StepFailure('cancelled'));
          await old.persist();
        }
        try {
          runtime = await this.components.runtime.readForTurn(identity);
          await this.lifecycle.pin(identity, turn, runtime.digest);
        } catch (error) { await this.components.conversations.finish(identity, turn, 'failed'); throw error; }
        const abort = new AbortController();
        let persisted: Promise<void> | undefined;
        state = { identity, turn, clientId: request.clientTurnId, abort, text: '', settled: Promise.resolve(),
          persist: () => persisted ??= state!.text.trim()
            ? this.components.conversations.writeAssistant(identity, turn, state!.text, abort.signal.aborted) : Promise.resolve() };
        this.active.set(turn.id, state);
      }
    } finally {
      release();
      if (this.admissions.get(identity.userId) === gate) this.admissions.delete(identity.userId);
    }
    if (!state || !runtime) {
      const saved = await this.lifecycle.metadata(identity, turn!.id);
      yield { type: 'turn', turnId: turn!.id, conversationId: turn!.conversationId, generation: turn!.generation,
        runtimeDigest: saved.runtime_digest, status: saved.status, created: false, ...(turn!.ephemeralScreen ? { ephemeralScreen: true } : {}) };
      yield { type: 'done' }; return; // A repeated request never buys another provider attempt or replays audio/actions.
    }
    const current = state;
    const signal = AbortSignal.any([current.abort.signal, external, AbortSignal.timeout(65_000)]);
    const queue = new BoundedChannel<AgentEvent>(256);
    queue.push({ type: 'turn', turnId: turn!.id, conversationId: turn!.conversationId, generation: turn!.generation,
      runtimeDigest: runtime.digest, status: 'active', created: true, ...(turn!.ephemeralScreen ? { ephemeralScreen: true } : {}), ...(internal ? { deliveryReceiptId: internal.receiptId } : {}) });
    current.settled = this.execute(current, runtime, request, signal, queue, mode)
      .catch(error => queue.end(error)).finally(() => { this.active.delete(current.turn.id); queue.end(); });
    try { for await (const event of queue) yield event; }
    finally { current.abort.abort(new StepFailure('cancelled')); await current.persist().catch(() => this.onError('turn_output_settlement_unknown')); }
  }

  private async execute(state: ActiveTurn, runtime: AgentRuntimeSnapshot, request: ConversationRequest,
    signal: AbortSignal, queue: BoundedChannel<AgentEvent>, mode: TurnMode): Promise<void> {
    const internal = mode.internal;
    const { identity, turn } = state, c = this.components;
    const started = performance.now(), trace = new AgentTrace(c.pool, identity, turn,Boolean(c.personal));
    let fencePending = false, firstOutput: number | undefined;
    const heartbeat = setInterval(() => {
      if (fencePending || signal.aborted) return;
      fencePending = true;
      void c.conversations.fence(identity, turn).catch(() => state.abort.abort(new StepFailure('cancelled')))
        .finally(() => { fencePending = false; });
    }, 1000);
    let guides: TurnGuides | undefined;
    let screenExpiry:ReturnType<typeof setTimeout>|undefined;
    try {
      const configuredModel = c.models.create(runtime, 'conversation');
      const model = mode.legacy ? { ...configuredModel, maxOutputTokens: Math.min(320, configuredModel.maxOutputTokens ?? 320) } : configuredModel;
      const camera = prepareTurnCamera(request.surface === 'app' && request.screen === CAMERA_SCREEN, mode.camera, model, trace);
      const [context, game, welcome] = await Promise.all([c.conversations.context(identity, model.maxContextTokens), this.gameContext(identity.userId),
        welcomes(runtime,request,Boolean(internal))&&c.personal?c.personal.welcome(identity).catch(()=>''):Promise.resolve('')]);
      const history = await c.activity.history(identity, turn.contextEpoch,
        [...new Set(context.messages.flatMap(message => message.sourceTurnId ? [message.sourceTurnId] : []))]);
      const prepared = prepareTurnContext(context, history, runtime, turn.occurredAt, game, welcome, internal ? '' : placeOf(request.screen, request.surface, request.companionGoal));
      trace.record('context.clock', prepared.clock);
      trace.record('context.loaded', { truncated: context.truncated, messages: context.messages.length,
        checkpoint_revision: context.checkpoint.revision, through_cursor: context.checkpoint.throughCursor });
      const offeredGuides=request.observation?.image?[]:availableToolGuides(runtime,request.surface==='companion',Boolean(internal));
      guides = new TurnGuides(this.cache.read(turn.conversationId, identity.userId, turn.contextEpoch, runtime.digest,
        offeredGuides), offeredGuides);
      const visualRequest=Boolean(request.observation?.image);
      let screen=request.observation&&request.surface==='companion'?new AgentScreenScope(request.observation,identity,turn,this.screens,hint=>{
        signal.throwIfAborted();queue.push(hint);
      }):undefined;
      let image:LanguageImage|null=null;
      if(visualRequest){
        if(model.images===true){
          try {image=screen?.image()??null;if(!image)trace.record('screen.image_expired',{});} catch {trace.record('screen.image_rejected',{});}
        } else trace.record('screen.image_unavailable',{});
        if(!image)screen=undefined;
        else trace.record('screen.image_attached',{});
      }
      // Acompañando sin imagen: por qué, según su celular, para que tu personaje diga qué hacer y no lo contradiga.
      const unavailableVisual=visualRequest&&!image?SCREEN_IMAGE_REJECTED
        :!internal&&request.surface==='companion'&&!request.observation?screenUnavailableNote(request.screenUnavailable):'';
      if(!internal&&request.surface==='companion'&&!request.observation)
        // En el nombre del evento (los datos pueden omitirse por privacidad): códigos del celular, nunca texto de la pantalla.
        trace.record(['screen.unavailable',request.screenUnavailable??'unreported',...(request.screenDetail?[request.screenDetail]:[])].join('.'),{});
      const screenMs=screen?.expiryMs();
      if(screenMs)screenExpiry=setTimeout(()=>{trace.record('screen.expired',{});state.abort.abort(new StepFailure('cancelled'));},screenMs);
      // Acompañando, si el celular declaró que puede abrir apps: el teléfono resuelve el nombre y responde qué hizo.
      const openApp=!internal&&request.surface==='companion'&&request.clientCapabilities?.appLaunch===1
        ?appOpenTool(identity,turn,this.apps,event=>{signal.throwIfAborted();queue.push(event);}):undefined;
      const tools = createAgentTools({ identity, turn, runtime, guides, jobs: c.jobs, memory: c.memory,
        personal:!screen&&request.clientCapabilities?.notebookViews===1?c.personal:undefined,screen,internalEvent:Boolean(internal),openApp,
        therapy:request.clientCapabilities?.therapy===1,
        ...(request.surface==='app'&&request.clientCapabilities?.companionStart===1?{companion:{ready:request.clientCapabilities.companionReady===1}}:{}),
        timeZone: context.root.timeZone, guidanceOnly: request.surface === 'companion', wake: () => c.runner.wake(),
        cancelJob: id => c.runner.cancel(id), emitAction: async (id, target) => { signal.throwIfAborted();
          const actionId=target.kind==='notebook'?await this.views.request(identity,turn,id,target):id;
          signal.throwIfAborted();queue.push({ type: 'action', id:actionId, target }); } })
        .filter(tool => (!visualRequest||Boolean(screen)||tool.declaration.name==='abrir_app')&&(!internal || ['recordar', 'consultar_trabajos'].includes(tool.declaration.name)));
      if (camera.tool) tools.push(camera.tool);
      const catalog=tools.some(tool=>tool.declaration.name==='runtime_load_skill')?'\nGuías opcionales disponibles: '+offeredGuides.map(guide=>`${guide.key}: ${guide.description}`).join('; '):'';
      // Fijas por modo, para que se relean del caché; lo que cambia en cada turno va en `context`.
      const instructions = prepared.instructions + catalog + '\nUsa solo las herramientas ofrecidas en este turno.';
      const turnContext = [prepared.context, unavailableVisual, camera.note, screen?screen.instructions(tools.some(tool=>tool.declaration.name==='screen_point'),tools.some(tool=>tool.declaration.name==='abrir_app')):'',
        request.trigger==='companion_start'?COMPANION_START_TURN:'', internal ? `Hay una preparación terminada llamada «${internal.label}».
El resultado es un aviso interno del servidor ya incluido en el contexto, no un mensaje nuevo de la persona.
Decide si conviene decirle brevemente que está lista. Si no aporta nada o ya se atendió en la conversación, puedes responder en silencio.
No inicies acciones, no vuelvas a encargar el trabajo, no recites todo el resultado ni simules que la persona pidió algo ahora.` : ''].filter(Boolean).join('\n');
      await runAgentTurn({ model, instructions, context: turnContext, messages: screenMessages(prepared.messages,image), history: visualRequest||screen?[]:prepared.history,
        tools, guides, internalEvent: Boolean(internal), signal, trace, fence: async () => {screen?.fence();await c.conversations.fence(identity, turn);screen?.fence();},
        pressure: async candidate => {
          const decision = await c.memory.pressure(identity, turn, context, candidate, model, runtime);
          trace.record('context.pressure', decision); c.runner.wake();
        },
        invoke: async (step, input, execute) => {
          const events = includedContextEvents(context.messages, prepared.messages, input.messages);
          await c.activity.recordInput(identity, turn, step, input, runtime.digest, events);
          return paidAgentStep(c.attempts, { identity, turn, runtime, role: 'conversation', signal, trace }, execute);
        },
        admit: (step, ordinal, call) => c.activity.admit(identity, turn, step, ordinal, call),
        complete: (id, exchange) => c.activity.complete(identity, turn, id, exchange),
        fail: (id, unknown) => c.activity.fail(identity, turn, id, unknown),
        available: async name => !(await c.runtime.readForTurn(identity)).configuration.tools.some(tool => tool.name === name && !tool.enabled),
        delta: async text => {
          signal.throwIfAborted(); firstOutput ??= performance.now() - started;
          state.text += text; queue.push({ type: 'text', delta: text });
        },
      });
      signal.throwIfAborted();
      await c.conversations.fence(identity, turn);
      await state.persist();
      await c.conversations.finish(identity, turn, 'completed');
      await this.lifecycle.observe(identity, turn, { llm_complete_ms: performance.now() - started,
        ...(firstOutput === undefined ? {} : { llm_first_token_ms: firstOutput }), total_ms: performance.now() - started }, Boolean(state.text));
      if (mode.legacy) await this.lifecycle.legacyOffered(identity, turn);
      if (internal && !state.text.trim()) await this.deliveries.receipt(identity, internal.receiptId,
        { playback: { heardMs: 0, interrupted: false } });
      queue.push({ type: 'done' });
    } catch (error) {
      const interrupted = externalCancellation(error, signal);
      state.abort.abort(error);
      await state.persist().catch(() => this.onError('turn_output_settlement_unknown'));
      await c.conversations.finish(identity, turn, interrupted ? 'cancelled' : 'failed')
        .catch(() => this.onError('turn_status_settlement_unknown'));
      trace.record('turn.failed', { code: isTimeout(signal.reason) ? 'timeout' : error instanceof StepFailure ? error.code : 'unavailable' });
      throw error;
    } finally {
      if(screenExpiry)clearTimeout(screenExpiry);
      c.activity.retireEphemeral(turn.id);
      clearInterval(heartbeat);
      if (guides&&!internal) this.cache.write(turn.conversationId, identity.userId, turn.contextEpoch, runtime.digest, guides.current(),guides.available().map(guide=>guide.key));
      if (!internal) await c.memory.scheduleCurator(identity, turn, runtime).then(() => c.runner.wake()).catch(() => this.onError('curator_schedule_failed'));
      await trace.flush().catch(() => this.onError('trace_storage_failed'));
    }
  }

  async interrupt(identity: AgentIdentity, turnId: string, receipt?: PlaybackReceipt): Promise<void> {
    const state = this.active.get(turnId);
    if (state?.identity.userId === identity.userId && state.identity.sessionId === identity.sessionId) {
      state.abort.abort(new StepFailure('cancelled')); await state.persist();
    }
    await this.lifecycle.interrupt(identity, turnId, receipt);
  }
  async close(): Promise<void> {
    this.closing = true;
    for (const state of this.active.values()) state.abort.abort(new StepFailure('cancelled'));
    await Promise.allSettled([...this.active.values()].map(state => state.persist()));
    let timeout: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([Promise.allSettled([...this.active.values()].map(state => state.settled)),
      new Promise<void>(resolve => { timeout = setTimeout(resolve, 3000); })]);
    if (timeout) clearTimeout(timeout);
  }
}
function externalCancellation(error: unknown, signal: AbortSignal): boolean {
  if (isTimeout(signal.reason)) return false;
  return signal.aborted || error instanceof StepFailure && error.code === 'cancelled';
}
function isTimeout(reason: unknown): boolean {
  return reason instanceof StepFailure && reason.code === 'timeout' || reason instanceof Error && reason.name === 'TimeoutError';
}
/** The welcome only where the ficha tools are offered: the app (not a screen guide) with notebook views and anotar_dato on. */
function welcomes(runtime:AgentRuntimeSnapshot,request:AgentTurnRequest,internal:boolean):boolean{
  return !internal&&request.surface==='app'&&!request.observation&&request.clientCapabilities?.notebookViews===1
    &&!runtime.configuration.tools.some(tool=>['anotar_dato','guardar_nombre'].includes(tool.name)&&!tool.enabled);
}
