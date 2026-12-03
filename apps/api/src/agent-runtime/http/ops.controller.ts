import { Body, Controller, Get, Post, Put, Param, Query, Req, Inject, UseGuards, HttpException } from '@nestjs/common';
import { agentConfigurationUpdateSchema, type AgentOpsProbeRequest, type AgentOpsTool } from '@mundoazul/shared';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CurrentSession } from '../../auth/session.guard.js';
import type { AuthSession } from '../../auth/auth.js';
import { AGENT_COMPONENTS, type AgentRuntimeComponents } from '../composition.js';
import { OpsSessionGuard } from './ops-guard.js';
import { agentHttpFailure } from './errors.js';
import { RuntimeConfigurationFailure } from '../runtime/validation.js';
import { INSTALLED_AGENT_TOOLS } from '../runtime/defaults.js';
import { AgentTrace } from '../postgres/trace.js';
import { retryAgentCheckpoint } from '../postgres/memory-repair.js';

const identity = (session: AuthSession) => ({ userId: session.user.id, sessionId: session.session.id });
const restoreSchema = z.object({ revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  expected_digest: z.string().regex(/^[a-f0-9]{64}$/), reason: z.string().trim().min(1).max(280) }).strict();
const probeSchema = z.object({ expected_digest: z.string().regex(/^[a-f0-9]{64}$/), model_id: z.string().max(80),
  role: z.enum(['conversation','curator','checkpoint','avatar']).optional(),
  reasoning: z.enum(['auto', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']), text: z.string().trim().min(1).max(300) }).strict();
const retrySchema = z.object({ expected_revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  reason: z.string().trim().min(1).max(280), acknowledge_cost: z.literal(true) }).strict();
function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new RuntimeConfigurationFailure('invalid_configuration');
  return parsed.data;
}

@Controller('ops')
@UseGuards(OpsSessionGuard)
export class AgentOpsController {
  constructor(@Inject(AGENT_COMPONENTS) private readonly agent: AgentRuntimeComponents) {}
  private async run<T>(action: () => Promise<T>): Promise<T> { try { return await action(); } catch (error) { return agentHttpFailure(error); } }
  private write(request: FastifyRequest): void {
    const allowed = [new URL(this.agent.env.BETTER_AUTH_URL).origin,
      ...this.agent.env.EXTRA_TRUSTED_ORIGINS.split(',').map(value => value.trim()).filter(Boolean),
      ...(this.agent.env.OPS_PUBLIC_URL ? [new URL(this.agent.env.OPS_PUBLIC_URL).origin] : [])];
    if (typeof request.headers.origin !== 'string' || !allowed.includes(request.headers.origin)) throw new RuntimeConfigurationFailure('forbidden');
  }
  @Get('me') me(@CurrentSession() session: AuthSession) {
    return this.run(async () => ({ ...await this.agent.ops.me(identity(session)), dropped_trace_events: AgentTrace.droppedEvents }));
  }
  @Get('contacts') contacts(@CurrentSession() session: AuthSession, @Query('q') query?: string, @Query('before') before?: string) {
    return this.run(async () => { const contacts = await this.agent.ops.contacts(identity(session), query, before);
      return { contacts, before: contacts.length === 50 ? contacts.at(-1)!.id : null }; });
  }
  @Get('contacts/:userId') contact(@CurrentSession() session: AuthSession, @Param('userId') userId: string, @Query('before') before?: string) {
    return this.run(() => this.agent.ops.contact(identity(session), userId, before === undefined ? undefined
      : parse(z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER), before)));
  }
  @Get('contacts/:userId/turns/:turnId') turn(@CurrentSession() session: AuthSession, @Param('userId') userId: string, @Param('turnId') turnId: string) {
    return this.run(() => this.agent.ops.turn(identity(session), userId, parse(z.uuid(), turnId)));
  }
  @Get('contacts/:userId/trace/:eventId') trace(@CurrentSession() session: AuthSession, @Param('userId') userId: string, @Param('eventId') eventId: string) {
    return this.run(() => this.agent.ops.trace(identity(session), userId, parse(z.uuid(), eventId)));
  }
  @Get('contacts/:userId/activity/:activityId') activity(@CurrentSession() session: AuthSession, @Param('userId') userId: string, @Param('activityId') activityId: string) {
    return this.run(() => this.agent.ops.activity(identity(session), userId, parse(z.uuid(), activityId)));
  }
  @Get('contacts/:userId/memory') memory(@CurrentSession() session: AuthSession, @Param('userId') userId: string) {
    return this.run(() => this.agent.ops.memory(identity(session), userId));
  }
  @Get('contacts/:userId/background') background(@CurrentSession() session: AuthSession, @Param('userId') userId: string) {
    return this.run(() => this.agent.ops.background(identity(session), userId));
  }
  @Post('contacts/:userId/memory/retry') retryMemory(@CurrentSession() session: AuthSession, @Param('userId') userId: string,
    @Body() body: unknown, @Req() request: FastifyRequest) {
    return this.run(async () => {
      this.write(request); const input = parse(retrySchema, body), owner = identity(session);
      const runtime = await this.agent.runtime.readOps(owner);
      const result = await retryAgentCheckpoint(this.agent.pool, owner, userId, input.expected_revision, input.reason, runtime);
      this.agent.runner.wake(); return result;
    });
  }
  @Get('contacts/:userId/costs') costs(@CurrentSession() session: AuthSession, @Param('userId') userId: string) {
    return this.run(() => this.agent.ops.costs(identity(session), userId));
  }
  @Get('configuration') configuration(@CurrentSession() session: AuthSession) { return this.run(() => this.agent.runtime.readOps(identity(session))); }
  @Put('configuration') update(@CurrentSession() session: AuthSession, @Body() body: unknown, @Req() request: FastifyRequest) {
    return this.run(async () => {
      this.write(request); const input = parse(agentConfigurationUpdateSchema, body);
      try { return await this.agent.runtime.update(identity(session), input.configuration, input.expected_digest, input.reason); }
      catch (error) { return this.conflict(session, error); }
    });
  }
  private async conflict(session: AuthSession, error: unknown): Promise<never> {
    if (!(error instanceof RuntimeConfigurationFailure) || error.code !== 'conflict') throw error;
    const current = await this.agent.runtime.readOps(identity(session));
    throw new HttpException({ code: 'conflict', message: 'Otra sesión guardó cambios. Recarga antes de volver a guardar.',
      current: { revision: current.revision, digest: current.digest } }, 409);
  }
  @Get('configuration/history') history(@CurrentSession() session: AuthSession) { return this.run(() => this.agent.runtime.history(identity(session))); }
  @Get('configuration/by-digest/:digest') historical(@CurrentSession() session: AuthSession, @Param('digest') digest: string) {
    return this.run(() => this.agent.runtime.byDigest(identity(session), parse(z.string().regex(/^[a-f0-9]{64}$/), digest)));
  }
  @Post('configuration/restore') restore(@CurrentSession() session: AuthSession, @Body() body: unknown, @Req() request: FastifyRequest) {
    return this.run(async () => { this.write(request); const input = parse(restoreSchema, body);
      try { return await this.agent.runtime.restore(identity(session), input.revision, input.expected_digest, input.reason); }
      catch (error) { return this.conflict(session, error); } });
  }
  @Get('tools') tools(@CurrentSession() session: AuthSession) {
    return this.run(async (): Promise<AgentOpsTool[]> => { await this.agent.ops.me(identity(session));
      return INSTALLED_AGENT_TOOLS.map(name => ({ name, label: name, description: toolDescriptions[name], input_summary: toolDescriptions[name],
        background: name === 'preparar_trabajo', default_enabled: true, requires: name.startsWith('phone_') ? ['phone-guidance']
          : ['world_visit', 'screen_open', 'activity_open'].includes(name) ? ['world-navigation'] : [], deadline_ms: 3000,
        interruption: ['preparar_trabajo', 'cancelar_trabajo'].includes(name) ? 'completes' : 'cancels' })); });
  }
  @Get('voices') voices(@CurrentSession() session: AuthSession) {
    return this.run(async () => { const config = await this.agent.runtime.readOps(identity(session));
      const voice = (id: string, label: string) => ({ id, label, provider_id: 'fish', language: 'es-PE', sample: 'unavailable' as const });
      const voices = [voice(this.agent.env.FISH_AUDIO_VOICE_ID_MALE, 'Flavio · Perú'), voice(this.agent.env.FISH_AUDIO_VOICE_ID_FEMALE, 'Camila · Perú')];
      if (!voices.some(item => item.id === config.configuration.tts.voice_id)) voices.push(voice(config.configuration.tts.voice_id, 'Voz configurada'));
      return { voices }; });
  }
  @Post('models/probe') probe(@CurrentSession() session: AuthSession, @Body() body: unknown, @Req() request: FastifyRequest) {
    return this.run(async () => { this.write(request); const input: AgentOpsProbeRequest = parse(probeSchema, body);
      const abort = new AbortController(), close = () => abort.abort();
      request.raw.once('aborted', close);
      try { return await this.agent.probe.run(identity(session), input, abort.signal); }
      finally { request.raw.removeListener('aborted', close); } });
  }
}
const toolDescriptions: Record<typeof INSTALLED_AGENT_TOOLS[number], string> = {
  runtime_load_skill: 'Lee una guía antes de usar sus herramientas.', world_visit: 'Solicita visitar una isla abierta.',
  activity_open: 'Solicita abrir una actividad publicada.', screen_open: 'Solicita abrir una pantalla de MundoAzul.',
  phone_guide: 'Guía por voz sobre WhatsApp, sin operar otra app.', recordar: 'Busca citas literales de esta persona.',
  preparar_trabajo: 'Prepara una explicación en segundo plano.', consultar_trabajos: 'Consulta preparaciones y sus resultados.',
  cancelar_trabajo: 'Cancela una preparación por su alias.',
  consultar_cuaderno:'Consulta declaraciones, objetivos, planes, notas y cuestionarios vigentes.',
  anotar_dato:'Anota en la ficha algo que la persona dijo de sí misma y quiere guardar.',guardar_nombre:'Guarda cómo quiere que la llamen, dicho por la persona.',
  crear_objetivo:'Prepara un objetivo en borrador.',
  activar_objetivo:'Activa un objetivo que la persona aceptó empezar.',proponer_plan:'Prepara un plan con actividades publicadas.',
  activar_plan:'Activa la versión de plan que eligió la persona.',anotar_nota:'Guarda una nota con las palabras de la persona.',
  registrar_avance:'Registra un autoinforme, sin acreditar acciones externas ni premios.',abrir_cuaderno:'Solicita una página y espera el recibo de la app.',
  screen_point:'Solicita una señal sobre una observación efímera vigente; no opera otras apps.',
  crear_mision:'Crea una misión aceptada, con el premio de Energía Azul que elige el personaje.',cancelar_mision:'Cancela una misión activa.',
  crear_mision_charla:'Crea una misión aceptada que se cumple conversando.',cumplir_mision:'Da por cumplida una misión de charla y acredita su premio una vez.',
  programar_aviso:'Programa un aviso al celular, una vez o cada día.',cancelar_aviso:'Cancela un aviso programado.',
  acompanar_en_otra_app:'Pide a la app encender Acompañarme para guiar en otra app; no opera esa app.',
  abrir_app:'Acompañando, pide al celular abrir una app o su página de Play Store y espera su recibo; no toca ni instala.',
};
