import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/env.js';
import { runtimeCredentials, runtimeDefaults, INSTALLED_AGENT_TOOLS } from '../src/agent-runtime/runtime/defaults.js';
import { runtimeDigest, validateRuntime,parseBoundedRuntime } from '../src/agent-runtime/runtime/validation.js';
import { AgentRuntimeStore } from '../src/agent-runtime/postgres/runtime-configuration.js';
import { agentTestDatabase } from './agent-test-db.js';

const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3100', ANTHROPIC_API_KEY: 'synthetic-anthropic', GOOGLE_GENERATIVE_AI_API_KEY: 'synthetic-google',
  GROQ_API_KEY: 'synthetic-groq', FISH_AUDIO_API_KEY: 'synthetic-fish' });
const defaults = runtimeDefaults(env);
const credentials = runtimeCredentials(env);
const database = agentTestDatabase();
const admin = { userId: 'agent-ops-admin', sessionId: 'agent-ops-admin-session' };
const viewer = { userId: 'agent-ops-viewer', sessionId: 'agent-ops-viewer-session' };

describe('runtime configuration invariants', () => {
  it('applies shared size, schema and unique-key invariants to trusted editorial releases',()=>{
    for(const editorial of [{...defaults.editorial,instructions:''},
      {...defaults.editorial,skills:[defaults.editorial.skills[0]!,defaults.editorial.skills[0]!] },
      {...defaults.editorial,skills:Array.from({length:5},(_,i)=>({key:'guide-'+i,description:'Guía',body:'x'.repeat(16000)}))}])
      expect(()=>parseBoundedRuntime({...defaults,editorial})).toThrowError('invalid_configuration');
  });
  it('retains digest independent of object serialization order', () => {
    expect(runtimeDigest(defaults)).toBe(runtimeDigest(Object.fromEntries(Object.entries(defaults).reverse()) as typeof defaults));
    expect(validateRuntime(defaults, credentials, INSTALLED_AGENT_TOOLS)).toEqual(defaults);
  });
  it('rejects incompatible effort, fake credential fields, provider destinations and unknown tools', () => {
    const invalid = [
      { ...defaults, conversation: { ...defaults.conversation, reasoning: 'minimal' } },
      { ...defaults, api_key: 'do-not-accept-secrets' },
      { ...defaults, providers: defaults.providers.map(p => ({ ...p, base_url: 'https://untrusted.invalid' })) },
      { ...defaults, tools: [{ name: 'unknown_tool', enabled: false, reason: 'test', changed_at: new Date().toISOString() }] },
    ];
    for (const value of invalid) expect(() => validateRuntime(value, credentials, INSTALLED_AGENT_TOOLS)).toThrow();
    expect(JSON.stringify(credentials)).not.toContain('synthetic-');
  });
});

describe.runIf(database)('runtime CAS and operator authorization on PostgreSQL', () => {
  const pool = database?.pool!;
  const store = new AgentRuntimeStore(pool, credentials, INSTALLED_AGENT_TOOLS);
  beforeAll(async () => {
    await database!.migrate();
    for (const [identity, role] of [[admin, 'admin'], [viewer, 'viewer']] as const) {
      await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING', [identity.userId, `${identity.userId}@agent.invalid`]);
      await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
        ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [identity.sessionId, identity.userId]);
      await pool.query('INSERT INTO agent_runtime.ops_operators(user_id,role) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET role=excluded.role', [identity.userId, role]);
    }
    await store.seed(defaults);
  });
  afterAll(async () => { await pool.end(); });

  it('applies changes to future snapshots and rejects a stale concurrent save', async () => {
    const before = await store.readOps(admin);
    const pinned = structuredClone(before);
    const nextConfig = { ...before.configuration, conversation: { ...before.configuration.conversation, reasoning: 'low' as const } };
    const next = await store.update(admin, nextConfig, before.digest, 'Prueba de esfuerzo');
    expect(next.revision).toBe(before.revision + 1);
    expect(next.digest).not.toBe(before.digest);
    expect(pinned.configuration.conversation.reasoning).toBe('auto');
    await expect(store.update(admin, defaults, before.digest, 'Cambio concurrente')).rejects.toMatchObject({ code: 'conflict' });
    await store.seed(defaults);
    expect((await store.readOps(admin)).digest).toBe(next.digest);
  });
  it('permits viewer reads but rejects mutations, expired sessions and normal users', async () => {
    const config = await store.readOps(viewer);
    await expect(store.update(viewer, defaults, config.digest, 'No autorizado')).rejects.toMatchObject({ code: 'forbidden' });
    await expect(store.readOps({ userId: 'agent-alice', sessionId: 'session-alice' })).rejects.toMatchObject({ code: 'forbidden' });
    await pool.query("UPDATE public.session SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1", [viewer.sessionId]);
    await expect(store.readOps(viewer)).rejects.toMatchObject({ code: 'forbidden' });
  });
  it('restores as a new audited version and retains immutable pricing provenance', async () => {
    const current = await store.readOps(admin);
    const original = (await pool.query('SELECT configuration FROM agent_runtime.runtime_versions WHERE revision=1')).rows[0].configuration;
    const restored = await store.restore(admin, 1, current.digest, 'Restauración de prueba');
    expect(restored.revision).toBe(current.revision + 1);
    expect(restored.configuration).toEqual(validateRuntime(original, credentials, INSTALLED_AGENT_TOOLS));
    await expect(pool.query('UPDATE agent_runtime.rate_cards SET pricing=$1', ['{}'])).rejects.toThrow('immutable_runtime_provenance');
    expect((await pool.query("SELECT * FROM agent_runtime.ops_audit_events WHERE action='runtime.updated'")).rowCount).toBeGreaterThanOrEqual(2);
  });
  it('previews and promotes only editorial with CAS, immutable history and a release audit, preserving all model and tool choices',async()=>{
    const before=await store.readOps(admin),{editorial,...settings}=before.configuration;
    const replacement={...editorial,instructions:editorial.instructions+'\nCambio editorial acotado.'};
    const preview=await store.promoteEditorial(replacement,before.digest,'Prueba de promoción');
    expect(preview).toMatchObject({applied:false,changed:true,revision:before.revision});
    expect((await store.readOps(admin)).digest).toBe(before.digest);
    const promoted=await store.promoteEditorial(replacement,before.digest,'Prueba de promoción',true);
    expect(promoted).toMatchObject({applied:true,changed:true,revision:before.revision+1});
    const {editorial:updated,...preserved}=(await store.readOps(admin)).configuration;
    expect(updated).toEqual(replacement);expect(preserved).toEqual(settings);
    await expect(store.promoteEditorial(editorial,before.digest,'Obsoleto',true)).rejects.toMatchObject({code:'conflict'});
    expect(await store.promoteEditorial(replacement,promoted.digest,'Idempotente',true)).toMatchObject({applied:false,changed:false});
    const audit=(await pool.query("SELECT operator_id,details FROM agent_runtime.ops_audit_events WHERE action='runtime.editorial.promoted' AND target=$1 AND details->>'revision'=$2",[promoted.digest,String(promoted.revision)])).rows;
    expect(audit).toEqual([{operator_id:null,details:{previous_digest:before.digest,revision:promoted.revision,reason:'Prueba de promoción',source:'release-cli'}}]);
    expect((await pool.query('SELECT configuration FROM agent_runtime.runtime_versions WHERE revision=$1',[before.revision])).rows[0].configuration).toEqual(before.configuration);
  });
});
