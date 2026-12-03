import { Controller, Get, Inject, type Provider, type DynamicModule, Module, type OnApplicationShutdown, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type pg from 'pg';
import { AiModels } from './ai/models.js';
import { AsistenteController } from './asistente/asistente.controller.js';
import { AsistenteService } from './asistente/asistente.service.js';
import { AvatarAiService } from './avatar-ai/avatar-ai.service.js';
import { createAuth } from './auth/auth.js';
import { EntryOptionsController } from './auth/entry-options.controller.js';
import { createOtpDelivery } from './auth/otp-delivery.js';
import { SessionGuard } from './auth/session.guard.js';
import { createDb, type Db } from './db/client.js';
import type { Env } from './env.js';
import { MeController } from './me/me.controller.js';
import { MeService } from './me/me.service.js';
import { AUTH, DB, ENV } from './tokens.js';
import { AgendaService } from './juego/agenda.service.js';
import { ttsProvider } from './voz/voz.config.js';
import { VozController } from './voz/voz.controller.js';
import { SpeechSessions } from './voz/speech-sessions.js';
import { TranscriptionController, transcriptionProvider } from './voz/transcription.controller.js';
import { TranscriptionSessions } from './voz/transcription-sessions.js';
import { JuegoController } from './juego/juego.controller.js';
import { JuegoService } from './juego/juego.service.js';
import { WorldController } from './world/world.controller.js';
import { AGENT_COMPONENTS, composeAgentRuntime } from './agent-runtime/composition.js';
import { AgentOpsController } from './agent-runtime/http/ops.controller.js';
import { OpsSessionGuard } from './agent-runtime/http/ops-guard.js';
import { AgentConversationController } from './agent-runtime/http/conversation.controller.js';
import { AgentRuntimeLifecycle } from './agent-runtime/http/lifecycle.js';
import { activityById } from '@mundoazul/shared';
import { PERSONAL_FACTS, PersonalFactsController } from './personalization/facts.controller.js';
import { PersonalFactStore } from './personalization/fact-store.js';
import { PERSONAL_JOURNEY, PersonalJourneyController } from './personalization/journey.controller.js';
import { JourneyStore } from './personalization/journey-store.js';
import { PersonalPlanExecutionStore } from './personalization/plan-execution-store.js';
import { PERSONAL_EXECUTIONS,PersonalPlanExecutionController } from './personalization/plan-execution.controller.js';
import { AvatarPhotoRounds } from './avatar-ai/photo-rounds.js';
import { AvatarPhotoRoundsController } from './avatar-ai/photo-rounds.controller.js';
import { HomeArrivalController } from './agent-runtime/http/home-arrival.controller.js';
import { PushDeviceController } from './avisos/push.controller.js';
import { NoticeLifecycle } from './avisos/notice-lifecycle.js';
import { NoticeSender } from './avisos/notice-sender.js';
import { FcmSender } from './avisos/fcm.js';

const POOL = Symbol('POOL');

@Controller('health')
class HealthController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  async get() {
    await this.db.execute(sql`select 1`);
    return { ok: true };
  }
}

class PoolCloser implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown() {
    await this.pool.end();
  }
}

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    const { db, pool } = createDb(env.DATABASE_URL, env.DB_POOL_MAX);
    const fcm = env.FCM_SERVICE_ACCOUNT_FILE ? FcmSender.fromFile(env.FCM_SERVICE_ACCOUNT_FILE) : null;
    const auth = createAuth(env, db, createOtpDelivery(env));
    const providers: Provider[] = [
      { provide: ENV, useValue: env },
      { provide: DB, useValue: db },
      { provide: POOL, useValue: pool },
      { provide: AUTH, useValue: auth },
      PoolCloser,
      SessionGuard,
      MeService,
      AiModels,
      AvatarAiService,
      JuegoService,
      AgendaService,
      AsistenteService,
      ttsProvider,
      transcriptionProvider,
      { provide: TranscriptionSessions, useFactory: () => new TranscriptionSessions() },
      { provide: SpeechSessions, useFactory: () => new SpeechSessions() },
      {provide:AvatarPhotoRounds,inject:[{token:AGENT_COMPONENTS,optional:true}],
        // Photos use the canonical structured role without exposing conversations or starting workers.
        useFactory:async(agent:Awaited<ReturnType<typeof composeAgentRuntime>>|undefined)=>new AvatarPhotoRounds(pool,
          agent??await composeAgentRuntime(pool,env,code=>Logger.warn(code,'AvatarRuntime')))},
    ];
    // Avisos con la app cerrada: solo con la cuenta de servicio de Firebase montada en el servidor.
    if (fcm) providers.push({ provide: NoticeLifecycle, useFactory: () => new NoticeLifecycle(new NoticeSender(pool, fcm)) });
    if (env.PERSONALIZATION_ENABLED) providers.push({ provide: PERSONAL_FACTS, useValue: new PersonalFactStore(pool) },
      { provide: PERSONAL_JOURNEY, useValue: new JourneyStore(pool) },
      { provide: PERSONAL_EXECUTIONS, useValue: new PersonalPlanExecutionStore(pool) });
    if (env.AGENT_RUNTIME_ENABLED) providers.push(OpsSessionGuard, AgentRuntimeLifecycle, {
      provide: AGENT_COMPONENTS, inject: [MeService, JuegoService],
      useFactory: (me: MeService, juego: JuegoService) => composeAgentRuntime(pool, env, code => Logger.warn(code, 'AgentRuntime'), async userId => {
        const [person, today, missions, notices] = await Promise.all([me.get(userId), juego.today(userId), juego.missionsSummary(userId),
          fcm ? juego.noticesSummary(userId) : Promise.resolve('')]);
        const pending = today.challenges.filter(item => !item.done).map(item => activityById(item.activityId)?.title).filter(Boolean);
        return `Nombre elegido por la persona: «${person.profile.nickname ?? 'vecino'}». Actividades pendientes de hoy: ${pending.join(', ') || 'ninguna'}.${missions ? ' ' + missions : ''}${notices ? ' ' + notices : ''}`;
      }),
    });
    return {
      module: AppModule,
      controllers: [HealthController, EntryOptionsController, MeController, PushDeviceController, AvatarPhotoRoundsController, WorldController, JuegoController, AsistenteController, VozController, TranscriptionController,
        ...(env.AGENT_RUNTIME_ENABLED ? [AgentOpsController, AgentConversationController,HomeArrivalController] : []),
        ...(env.PERSONALIZATION_ENABLED ? [PersonalFactsController,PersonalJourneyController,PersonalPlanExecutionController] : [])],
      providers,
    };
  }
}
