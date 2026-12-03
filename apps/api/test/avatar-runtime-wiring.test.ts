import { beforeEach, describe, expect, it, vi } from 'vitest';
const { pool, runtime, compose } = vi.hoisted(() => {
  const pool = { end: vi.fn() };
  const runtime = { marker: 'canonical-avatar-runtime' };
  return { pool, runtime, compose: vi.fn(async (..._args: unknown[]) => runtime) };
});
vi.mock('../src/db/client.js', () => ({ createDb: () => ({ db: {}, pool }) }));
vi.mock('../src/auth/auth.js', () => ({ createAuth: () => ({}) }));
vi.mock('../src/agent-runtime/composition.js', async (original) => ({
  ...await original<typeof import('../src/agent-runtime/composition.js')>(), composeAgentRuntime: compose,
}));
import { AppModule } from '../src/app.module.js';
import { AvatarPhotoRounds } from '../src/avatar-ai/photo-rounds.js';
import { AgentRuntimeLifecycle } from '../src/agent-runtime/http/lifecycle.js';
import { AgentConversationController } from '../src/agent-runtime/http/conversation.controller.js';
import { PersonalFactsController } from '../src/personalization/facts.controller.js';
import { loadEnv } from '../src/env.js';

describe('avatar structured runtime with public agent features disabled', () => {
  beforeEach(() => compose.mockClear());
  const module = () => AppModule.forRoot(loadEnv({
    NODE_ENV: 'test', DATABASE_URL: 'postgresql://unused/mundoazul_agent_test',
    BETTER_AUTH_SECRET: 'synthetic-test-key-with-at-least-thirty-two-characters',
    BETTER_AUTH_URL: 'http://localhost:3100', OTP_DELIVERY: 'disabled',
    AGENT_RUNTIME_ENABLED: 'false', PERSONALIZATION_ENABLED: 'false',
  }));
  it('makes the canonical photo role available without registering conversations or job lifecycle', async () => {
    const configured = module();
    const provider = configured.providers!.find(p => typeof p === 'object' && 'provide' in p && p.provide === AvatarPhotoRounds);
    expect(provider && 'useFactory' in provider).toBe(true);
    if (!provider || !('useFactory' in provider)) throw Error('photo provider missing');
    expect(await provider.useFactory(undefined)).toBeInstanceOf(AvatarPhotoRounds);
    expect(compose).toHaveBeenCalledOnce();
    expect(compose.mock.calls[0]?.[0]).toBe(pool);
    expect(configured.controllers).not.toContain(AgentConversationController);
    expect(configured.controllers).not.toContain(PersonalFactsController);
    expect(configured.providers).not.toContain(AgentRuntimeLifecycle);
  });
  it('reuses an already composed runtime instead of creating a second one', async () => {
    const provider = module().providers!.find(p => typeof p === 'object' && 'provide' in p && p.provide === AvatarPhotoRounds);
    if (!provider || !('useFactory' in provider)) throw Error('photo provider missing');
    expect(await provider.useFactory(runtime)).toBeInstanceOf(AvatarPhotoRounds);
    expect(compose).not.toHaveBeenCalled();
  });
});
