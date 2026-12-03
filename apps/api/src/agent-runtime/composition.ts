import type pg from 'pg';
import type { Env } from '../env.js';
import { AgentConversationStore } from './postgres/conversations.js';
import { AgentRuntimeStore } from './postgres/runtime-configuration.js';
import { AgentOpsReader } from './postgres/ops-reader.js';
import { AgentActivityStore } from './postgres/activity.js';
import { AgentAttemptStore } from './postgres/attempts.js';
import { AgentJobStore } from './postgres/jobs.js';
import { AgentMemoryStore } from './postgres/memory.js';
import { runtimeCredentials, runtimeDefaults, INSTALLED_AGENT_TOOLS } from './runtime/defaults.js';
import { AgentModelFactory } from './providers/model-factory.js';
import { AgentModelProbe } from './runtime/probe.js';
import { AgentJobRunner } from './jobs/runner.js';
import { checkpointHandler, curatorHandler } from './jobs/memory-handlers.js';
import type { AgentJobHandler, AgentJobKind } from './jobs/ports.js';
import { preparationHandler } from './jobs/preparation-handler.js';
import { AgentConversationEngine, type AgentGameContext } from './engine/conversation-engine.js';
import { AgentDeliveryStore } from './postgres/deliveries.js';
import { AgentMediaRuntime } from './providers/media-runtime.js';
import { AgentNotifications } from './postgres/notifications.js';
import { AgentPersonalDomain } from '../personalization/agent-domain.js';
import { AgentViewActions } from './postgres/view-actions.js';
import { HomeArrivalStore } from './postgres/home-arrivals.js';

export const AGENT_COMPONENTS = Symbol('AGENT_COMPONENTS');
export type AgentRuntimeComponents = Awaited<ReturnType<typeof composeAgentRuntime>>;

export async function composeAgentRuntime(pool: pg.Pool, env: Env, onError: (code: string) => void = () => {},
  gameContext: AgentGameContext = async () => '') {
  const runtime = new AgentRuntimeStore(pool, runtimeCredentials(env), INSTALLED_AGENT_TOOLS);
  await runtime.seed(runtimeDefaults(env));
  const conversations = new AgentConversationStore(pool), activity = new AgentActivityStore(pool);
  const attempts = new AgentAttemptStore(pool), jobs = new AgentJobStore(pool), memory = new AgentMemoryStore(pool);
  const models = new AgentModelFactory(env), ops = new AgentOpsReader(pool);
  const dependencies = { pool, models, attempts, jobs };
  const handlers = new Map<AgentJobKind, AgentJobHandler>([
    ['checkpoint.compact', checkpointHandler(dependencies)], ['memory.curate', curatorHandler(dependencies)],
    ['assistant.prepare', preparationHandler(dependencies)],
  ]);
  const runner = new AgentJobRunner(jobs, handlers, onError);
  const probe = new AgentModelProbe(pool, runtime, models, attempts);
  const media = new AgentMediaRuntime(env, attempts);
  const personal=env.PERSONALIZATION_ENABLED?new AgentPersonalDomain(pool,{notices:Boolean(env.FCM_SERVICE_ACCOUNT_FILE)}):undefined;
  const engine = new AgentConversationEngine({ pool, conversations, runtime, activity, attempts, memory, jobs, runner, models,personal }, gameContext, onError);
  return { env, pool, runtime, conversations, activity, attempts, jobs, memory, models, ops, runner, probe, engine,
    deliveries: new AgentDeliveryStore(pool),views:new AgentViewActions(pool),arrivals:new HomeArrivalStore(pool), media, notifications: new AgentNotifications(pool, onError) };
}
