import { parseArgs } from 'node:util';
import { createDb } from '../db/client.js';
import { loadEnv } from '../env.js';
import { ASSISTANT_INSTRUCTIONS } from '../asistente/assistant-instructions.js';
import { ASSISTANT_SKILLS } from '../asistente/skills.generated.js';
import { AgentRuntimeStore } from './postgres/runtime-configuration.js';
import { RuntimeConfigurationFailure } from './runtime/validation.js';

// Defaults to a CAS-guarded preview. Never prints configuration, credentials or personal text.
let pool:ReturnType<typeof createDb>['pool']|undefined;
try {
  const {values}=parseArgs({options:{'expected-digest':{type:'string'},reason:{type:'string'},apply:{type:'boolean',default:false}}});
  const expectedDigest=values['expected-digest']??'',reason=values.reason?.trim()??'';
  if(!/^[a-f0-9]{64}$/.test(expectedDigest)||!reason||reason.length>280)throw new RuntimeConfigurationFailure('invalid_configuration');
  const env=loadEnv();
  if(!env.AGENT_RUNTIME_ENABLED)throw new RuntimeConfigurationFailure('forbidden');
  pool=createDb(env.DATABASE_URL,1).pool;
  const editorial={instructions:ASSISTANT_INSTRUCTIONS,skills:ASSISTANT_SKILLS.map(skill=>({key:skill.key,description:skill.description,body:skill.markdown}))};
  console.log(JSON.stringify(await new AgentRuntimeStore(pool,[],[]).promoteEditorial(editorial,expectedDigest,reason,values.apply)));
} catch(error) {
  console.error(JSON.stringify({code:error instanceof RuntimeConfigurationFailure?error.code:'editorial_promotion_unavailable'}));
  process.exitCode=1;
} finally {await pool?.end();}
