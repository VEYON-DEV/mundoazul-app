import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe,expect,it } from 'vitest';

const entry=fileURLToPath(new URL('../src/agent-runtime/editorial-release-cli.ts',import.meta.url));
const env={PATH:process.env.PATH,NODE_ENV:'test',DATABASE_URL:'postgresql://127.0.0.1:1/not_used',BETTER_AUTH_URL:'http://localhost:3100',
  BETTER_AUTH_SECRET:'x'.repeat(32),AGENT_RUNTIME_ENABLED:'false'};
describe('editorial release command fails before any connection or provider request',()=>{
  it.each([[],['--apply'],['--expected-digest','invalid','--reason','Motivo'],['--expected-digest','a'.repeat(64),'--reason','   ']].map(args=>({args})))('rejects invalid arguments $args',({args})=>{
    const r=spawnSync(process.execPath,['--import','tsx',entry,...args],{env,encoding:'utf8',timeout:10000});
    expect(r.status).toBe(1);expect(r.stdout).toBe('');expect(JSON.parse(r.stderr)).toEqual({code:'invalid_configuration'});
  });
  it('requires the runtime flag before connecting, even for a preview',()=>{
    const r=spawnSync(process.execPath,['--import','tsx',entry,'--expected-digest','a'.repeat(64),'--reason','Motivo'],{env,encoding:'utf8',timeout:10000});
    expect(r.status).toBe(1);expect(r.stdout).toBe('');expect(JSON.parse(r.stderr)).toEqual({code:'forbidden'});
  });
});
